import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type {
  BoardColumnQuery,
  ConversationContactProfile,
  ConversationCounts,
  ConversationSummaryRecord,
  ConversationDetail,
  ConversationListFilter,
  ConversationPage,
  ConversationSummary,
  ConversationTimelineItem,
  MessageContent,
  PipelineBoardColumnData,
  PipelineBoardFilter,
  PortalConversationQueryPort,
} from '../../domain';
import {
  AssignmentEventType,
  isStagePreset,
  MAX_BOARD_CARDS_PER_STAGE,
  messagePreview,
  REPLY_WINDOW_MS,
} from '../../domain';
import { PrismaService } from '../prisma/prisma.service';
import { toTag } from './prisma-conversation-tag.repository';
import {
  toDomainChannelType,
  toDomainConversationStatus,
  toDomainMessageDeliveryStatus,
  toDomainMessageDirection,
  toPrismaChannelType,
  toPrismaConversationStatus,
} from './mappers/enum.mapper';

/** Upper bound of timeline messages loaded for one conversation detail. */
/** A conversation's detail shows at most its newest N messages (and no event older than them). */
export const MAX_TIMELINE_MESSAGES = 500;

interface CursorPosition {
  readonly lastMessageAt: Date;
  readonly id: string;
}

export function encodeConversationCursor(position: CursorPosition): string {
  return Buffer.from(`${position.lastMessageAt.toISOString()}|${position.id}`, 'utf8').toString('base64url');
}

export function decodeConversationCursor(cursor: string): CursorPosition | null {
  const [iso, id] = Buffer.from(cursor, 'base64url').toString('utf8').split('|');
  const lastMessageAt = new Date(iso ?? '');
  return id && !Number.isNaN(lastMessageAt.getTime()) ? { lastMessageAt, id } : null;
}

const SUMMARY_INCLUDE = {
  messages: { select: { content: true }, orderBy: { createdAt: 'desc' }, take: 1 },
  assignedUser: { select: { id: true, name: true } },
  tagLinks: {
    select: { source: true, tag: { select: { id: true, name: true, color: true, aiDescription: true } } },
    orderBy: { tag: { name: 'asc' } },
  },
} satisfies Prisma.ConversationInclude;

type ConversationRow = Prisma.ConversationGetPayload<{ include: typeof SUMMARY_INCLUDE }>;

@Injectable()
export class PrismaPortalConversationQuery implements PortalConversationQueryPort {
  constructor(private readonly prisma: PrismaService) {}

  async list(tenantId: string, filter: ConversationListFilter): Promise<ConversationPage> {
    const where: Prisma.ConversationWhereInput[] = [{ tenantId }];
    if (filter.status) where.push({ status: toPrismaConversationStatus(filter.status) });
    if (filter.channel) where.push({ channel: toPrismaChannelType(filter.channel) });
    if (filter.search?.trim()) {
      const search = filter.search.trim();
      where.push({
        OR: [
          { contactDisplayName: { contains: search, mode: 'insensitive' } },
          { contactExternalId: { contains: search } },
        ],
      });
    }
    if (filter.view === 'unassigned') where.push({ status: 'WAITING_HUMAN', assignedUserId: null });
    if (filter.view === 'mine') where.push({ status: 'WAITING_HUMAN', assignedUserId: filter.viewerUserId ?? '' });
    if (filter.tagId) where.push({ tagLinks: { some: { tagId: filter.tagId } } });
    if (filter.onlyLeads) {
      where.push({ id: { in: await this.leadConversationIds(tenantId) } });
    }
    const direction = filter.sort === 'oldest' ? 'asc' : 'desc';
    const after = direction === 'asc' ? 'gt' : 'lt';
    const cursor = filter.cursor ? decodeConversationCursor(filter.cursor) : null;
    if (cursor) {
      where.push({
        OR: [
          { lastMessageAt: { [after]: cursor.lastMessageAt } },
          { lastMessageAt: cursor.lastMessageAt, id: { [after]: cursor.id } },
        ],
      });
    }

    const rows = await this.prisma.conversation.findMany({
      where: { AND: where },
      orderBy: [{ lastMessageAt: direction }, { id: direction }],
      take: filter.limit + 1,
      include: SUMMARY_INCLUDE,
    });
    const page = rows.slice(0, filter.limit);
    const flags = await this.flagsFor(
      tenantId,
      page.map((row) => row.id),
    );
    const last = page[page.length - 1];
    return {
      items: page.map((row) => this.toSummary(row, flags)),
      nextCursor:
        rows.length > filter.limit && last
          ? encodeConversationCursor({ lastMessageAt: last.lastMessageAt, id: last.id })
          : null,
    };
  }

  async detail(tenantId: string, conversationId: string): Promise<ConversationDetail | null> {
    const row = await this.prisma.conversation.findFirst({
      where: { id: conversationId, tenantId },
      include: SUMMARY_INCLUDE,
    });
    if (!row) {
      return null;
    }

    const [newestMessages, tools, handoffs, assignments, stageMoves, lastInbound, aiSummary] = await Promise.all([
      this.prisma.message.findMany({
        where: { conversationId, tenantId },
        orderBy: { createdAt: 'desc' },
        take: MAX_TIMELINE_MESSAGES,
        select: { id: true, direction: true, content: true, deliveryStatus: true, sentByName: true, createdAt: true },
      }),
      this.prisma.aiToolExecutionLog.findMany({
        where: { conversationId, tenantId },
        select: { toolName: true, succeeded: true, countedAsLead: true, createdAt: true },
      }),
      this.prisma.conversationHandoff.findMany({
        where: { conversationId, tenantId },
        select: { reason: true, createdAt: true },
      }),
      this.prisma.conversationAssignmentEvent.findMany({
        where: { conversationId, tenantId },
        select: { type: true, actorName: true, fromName: true, createdAt: true },
      }),
      this.prisma.conversationStageEvent.findMany({
        where: { conversationId, tenantId },
        select: {
          toStageName: true,
          toStagePreset: true,
          toStageKind: true,
          lossReason: true,
          actorName: true,
          createdAt: true,
        },
      }),
      this.prisma.message.findFirst({
        where: { conversationId, tenantId, direction: 'INBOUND' },
        orderBy: { createdAt: 'desc' },
        select: { createdAt: true },
      }),
      this.prisma.conversationSummary.findFirst({
        where: { tenantId, conversationId },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const messages = [...newestMessages].reverse();
    // When the message history was cut, events older than the first shown message are cut too.
    const shownFrom =
      newestMessages.length === MAX_TIMELINE_MESSAGES ? (messages[0]?.createdAt ?? new Date(0)) : new Date(0);
    const shown = (event: { createdAt: Date }): boolean => event.createdAt >= shownFrom;

    const timeline: ConversationTimelineItem[] = [
      ...messages.map((message): ConversationTimelineItem => ({
        kind: 'message',
        id: message.id,
        direction: toDomainMessageDirection(message.direction),
        content: message.content as unknown as MessageContent,
        deliveryStatus: toDomainMessageDeliveryStatus(message.deliveryStatus),
        sentBy: message.sentByName ? { name: message.sentByName } : null,
        at: message.createdAt,
      })),
      ...tools.filter(shown).map((tool): ConversationTimelineItem => ({
        kind: 'tool',
        toolName: tool.toolName,
        succeeded: tool.succeeded,
        countedAsLead: tool.countedAsLead,
        at: tool.createdAt,
      })),
      ...handoffs.filter(shown).map((handoff): ConversationTimelineItem => ({
        kind: 'handoff',
        reason: handoff.reason,
        at: handoff.createdAt,
      })),
      ...assignments.filter(shown).map((event): ConversationTimelineItem => ({
        kind: 'assignment',
        type: AssignmentEventType[event.type],
        actorName: event.actorName,
        fromName: event.fromName,
        at: event.createdAt,
      })),
      ...stageMoves.filter(shown).map((event): ConversationTimelineItem => ({
        kind: 'stage',
        toStage: event.toStageKind
          ? {
              name: event.toStageName,
              preset: isStagePreset(event.toStagePreset) ? event.toStagePreset : null,
              kind: event.toStageKind,
            }
          : null,
        lossReason: event.lossReason,
        actorName: event.actorName,
        at: event.createdAt,
      })),
    ].sort((a, b) => a.at.getTime() - b.at.getTime());

    const flags = {
      leads: new Set(tools.some((tool) => tool.countedAsLead) ? [conversationId] : []),
      handoffs: new Set(handoffs.length > 0 ? [conversationId] : []),
    };
    const replyWindowEndsAt = lastInbound ? new Date(lastInbound.createdAt.getTime() + REPLY_WINDOW_MS) : null;
    return {
      summary: this.toSummary(row, flags),
      timeline,
      replyWindowEndsAt,
      aiSummary: aiSummaryOf(aiSummary),
    };
  }

  async counts(tenantId: string, viewerUserId: string): Promise<ConversationCounts> {
    const [all, unassigned, mine, leads] = await Promise.all([
      this.prisma.conversation.count({ where: { tenantId } }),
      this.prisma.conversation.count({ where: { tenantId, status: 'WAITING_HUMAN', assignedUserId: null } }),
      this.prisma.conversation.count({ where: { tenantId, status: 'WAITING_HUMAN', assignedUserId: viewerUserId } }),
      this.countLeadConversations(tenantId),
    ]);
    return { all, unassigned, mine, leads };
  }

  async contactProfile(tenantId: string, conversationId: string): Promise<ConversationContactProfile | null> {
    const row = await this.prisma.conversation.findFirst({
      where: { id: conversationId, tenantId },
      select: { channel: true, contactExternalId: true, contactDisplayName: true, createdAt: true },
    });
    if (!row) {
      return null;
    }
    const [inboundMessages, leads] = await Promise.all([
      this.prisma.message.count({ where: { tenantId, conversationId, direction: 'INBOUND' } }),
      this.prisma.aiToolExecutionLog.findMany({
        where: { tenantId, conversationId, countedAsLead: true },
        orderBy: { createdAt: 'desc' },
        select: { toolName: true, arguments: true, createdAt: true },
      }),
    ]);
    const newest = leads[0];
    return {
      contact: { externalId: row.contactExternalId, displayName: row.contactDisplayName },
      channel: toDomainChannelType(row.channel),
      firstContactAt: row.createdAt,
      inboundMessages,
      leads: leads.length,
      latestLead: newest
        ? { toolName: newest.toolName, fields: leadFields(newest.arguments), at: newest.createdAt }
        : null,
    };
  }

  async pipelineBoard(
    tenantId: string,
    columns: readonly BoardColumnQuery[],
    filter: PipelineBoardFilter,
  ): Promise<PipelineBoardColumnData[]> {
    const scope: Prisma.ConversationWhereInput[] = [{ tenantId }];
    if (filter.assigneeId) scope.push({ assignedUserId: filter.assigneeId });
    if (filter.tagId) scope.push({ tagLinks: { some: { tagId: filter.tagId } } });
    const columnWhere = (column: BoardColumnQuery): Prisma.ConversationWhereInput => ({
      AND: [
        ...scope,
        { pipelineStageId: column.stageId },
        ...(column.closedSince ? [{ stageChangedAt: { gte: column.closedSince } }] : []),
      ],
    });

    const [totals, cards] = await Promise.all([
      this.prisma.conversation.groupBy({
        by: ['pipelineStageId'],
        where: { OR: columns.map(columnWhere) },
        _count: { _all: true },
        _sum: { dealValue: true },
      }),
      Promise.all(
        columns.map((column) =>
          this.prisma.conversation.findMany({
            where: columnWhere(column),
            orderBy: [{ stageChangedAt: 'desc' }, { id: 'desc' }],
            take: MAX_BOARD_CARDS_PER_STAGE,
            include: SUMMARY_INCLUDE,
          }),
        ),
      ),
    ]);
    const flags = await this.flagsFor(
      tenantId,
      cards.flat().map((row) => row.id),
    );
    return columns.map((column, index) => {
      const total = totals.find((row) => row.pipelineStageId === column.stageId);
      return {
        stageId: column.stageId,
        count: total?._count._all ?? 0,
        totalValue: total?._sum.dealValue?.toFixed(2) ?? '0.00',
        conversations: (cards[index] ?? []).map((row) => this.toSummary(row, flags)),
      };
    });
  }

  /** Polled every 15 s by every open portal: counted in the database, not by loading the ids. */
  private async countLeadConversations(tenantId: string): Promise<number> {
    const [row] = await this.prisma.$queryRaw<{ leads: number }[]>`
      SELECT COUNT(DISTINCT "conversationId")::int AS leads
      FROM "ai_tool_execution_logs"
      WHERE "tenantId" = ${tenantId} AND "countedAsLead" = true`;
    return row?.leads ?? 0;
  }

  private async leadConversationIds(tenantId: string): Promise<string[]> {
    const rows = await this.prisma.aiToolExecutionLog.findMany({
      where: { tenantId, countedAsLead: true },
      distinct: ['conversationId'],
      select: { conversationId: true },
    });
    return rows.map((row) => row.conversationId);
  }

  private async flagsFor(
    tenantId: string,
    conversationIds: string[],
  ): Promise<{ leads: Set<string>; handoffs: Set<string> }> {
    if (conversationIds.length === 0) {
      return { leads: new Set(), handoffs: new Set() };
    }
    const [leads, handoffs] = await Promise.all([
      this.prisma.aiToolExecutionLog.findMany({
        where: { tenantId, countedAsLead: true, conversationId: { in: conversationIds } },
        distinct: ['conversationId'],
        select: { conversationId: true },
      }),
      this.prisma.conversationHandoff.findMany({
        where: { tenantId, conversationId: { in: conversationIds } },
        distinct: ['conversationId'],
        select: { conversationId: true },
      }),
    ]);
    return {
      leads: new Set(leads.map((row) => row.conversationId)),
      handoffs: new Set(handoffs.map((row) => row.conversationId)),
    };
  }

  private toSummary(row: ConversationRow, flags: { leads: Set<string>; handoffs: Set<string> }): ConversationSummary {
    const last = row.messages[0];
    return {
      id: row.id,
      channel: toDomainChannelType(row.channel),
      contact: { externalId: row.contactExternalId, displayName: row.contactDisplayName },
      status: toDomainConversationStatus(row.status),
      lastMessageAt: row.lastMessageAt,
      lastMessagePreview: last ? messagePreview(last.content as unknown as MessageContent) : null,
      hasLead: flags.leads.has(row.id),
      hasHandoff: flags.handoffs.has(row.id),
      assignee: row.assignedUser ? { id: row.assignedUser.id, name: row.assignedUser.name } : null,
      tags: row.tagLinks.map(({ source, tag }) => ({ ...toTag(tag), byBot: source === 'BOT' })),
      pipeline: row.pipelineStageId
        ? {
            stageId: row.pipelineStageId,
            dealValue: row.dealValue?.toFixed(2) ?? null,
            stageChangedAt: row.stageChangedAt,
            lossReason: row.lossReason,
            lossNote: row.lossNote,
          }
        : null,
    };
  }
}

type SummaryRow = Prisma.ConversationSummaryGetPayload<object>;

function aiSummaryOf(row: SummaryRow | null): ConversationSummaryRecord | null {
  return row
    ? {
        tenantId: row.tenantId,
        conversationId: row.conversationId,
        text: row.text,
        trigger: row.trigger,
        requestedByUserId: row.requestedByUserId,
        requestedByName: row.requestedByName,
        at: row.createdAt,
      }
    : null;
}

/** The arguments a lead tool received, as text the agent can read (empty values left out). */
function leadFields(args: Prisma.JsonValue): Record<string, string> {
  if (args === null || typeof args !== 'object' || Array.isArray(args)) {
    return {};
  }
  const fields: Record<string, string> = {};
  for (const [key, value] of Object.entries(args)) {
    if (value === null || value === undefined || value === '') continue;
    fields[key] =
      typeof value === 'boolean'
        ? value
          ? 'sí'
          : 'no'
        : typeof value === 'object'
          ? JSON.stringify(value)
          : String(value);
  }
  return fields;
}
