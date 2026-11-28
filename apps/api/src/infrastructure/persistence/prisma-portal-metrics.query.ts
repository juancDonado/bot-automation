import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type {
  ChannelMetrics,
  ChannelType,
  DailyMessages,
  MetricsOutcomes,
  MetricsPeriod,
  MetricsTotals,
  PipelineMetricsData,
  PipelineStageCount,
  PortalMetricsQueryPort,
} from '../../domain';
import { PrismaService } from '../prisma/prisma.service';

/** COUNT(*) comes back as bigint; percentiles as numeric/float. */
const toNumber = (value: bigint | number | null | undefined): number => Number(value ?? 0);

type StageGroup = {
  pipelineStageId: string | null;
  _count: { _all: number };
  _sum: { dealValue: Prisma.Decimal | null };
};

function toStageCounts(groups: readonly StageGroup[]): PipelineStageCount[] {
  return groups.flatMap((group) =>
    group.pipelineStageId === null
      ? []
      : [
          {
            stageId: group.pipelineStageId,
            count: group._count._all,
            value: group._sum.dealValue?.toFixed(2) ?? '0.00',
          },
        ],
  );
}

/**
 * Dashboard aggregations in SQL. Every statement filters by "tenantId" and
 * by [from, to). Timestamps are stored as UTC `timestamp without time zone`,
 * hence `("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE tz` to get local days.
 */
@Injectable()
export class PrismaPortalMetricsQuery implements PortalMetricsQueryPort {
  constructor(private readonly prisma: PrismaService) {}

  async totals(tenantId: string, { from, to }: MetricsPeriod): Promise<MetricsTotals> {
    const [row] = await this.prisma.$queryRaw<
      { conversations: bigint; inbound: bigint; leads: bigint; handoffs: bigint }[]
    >(Prisma.sql`
      SELECT
        (SELECT COUNT(DISTINCT "conversationId") FROM "messages"
          WHERE "tenantId" = ${tenantId} AND "direction" = 'INBOUND'
            AND "createdAt" >= ${from} AND "createdAt" < ${to}) AS conversations,
        (SELECT COUNT(*) FROM "messages"
          WHERE "tenantId" = ${tenantId} AND "direction" = 'INBOUND'
            AND "createdAt" >= ${from} AND "createdAt" < ${to}) AS inbound,
        (SELECT COUNT(*) FROM "ai_tool_execution_logs"
          WHERE "tenantId" = ${tenantId} AND "countedAsLead"
            AND "createdAt" >= ${from} AND "createdAt" < ${to}) AS leads,
        (SELECT COUNT(*) FROM "conversation_handoffs"
          WHERE "tenantId" = ${tenantId}
            AND "createdAt" >= ${from} AND "createdAt" < ${to}) AS handoffs
    `);
    return {
      conversations: toNumber(row?.conversations),
      inboundMessages: toNumber(row?.inbound),
      leads: toNumber(row?.leads),
      handoffs: toNumber(row?.handoffs),
    };
  }

  async messagesPerDay(tenantId: string, { from, to, tz }: MetricsPeriod): Promise<readonly DailyMessages[]> {
    const rows = await this.prisma.$queryRaw<{ day: string; inbound: bigint; bot_replies: bigint }[]>(Prisma.sql`
      SELECT
        to_char(date_trunc('day', ("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${tz}), 'YYYY-MM-DD') AS day,
        COUNT(*) FILTER (WHERE "direction" = 'INBOUND') AS inbound,
        COUNT(*) FILTER (WHERE "direction" = 'OUTBOUND' AND "deliveryStatus" = 'SENT'
                           AND "inReplyToExternalMessageId" IS NOT NULL) AS bot_replies
      FROM "messages"
      WHERE "tenantId" = ${tenantId} AND "createdAt" >= ${from} AND "createdAt" < ${to}
      GROUP BY 1
      ORDER BY 1
    `);
    return rows.map((row) => ({ day: row.day, inbound: toNumber(row.inbound), botReplies: toNumber(row.bot_replies) }));
  }

  async outcomes(tenantId: string, { from, to }: MetricsPeriod): Promise<MetricsOutcomes> {
    const [row] = await this.prisma.$queryRaw<
      { handed_off: bigint; lead: bigint; bot: bigint; other: bigint }[]
    >(Prisma.sql`
      WITH convs AS (
        SELECT DISTINCT "conversationId" AS id FROM "messages"
        WHERE "tenantId" = ${tenantId} AND "direction" = 'INBOUND'
          AND "createdAt" >= ${from} AND "createdAt" < ${to}
      ), handed AS (
        SELECT DISTINCT "conversationId" AS id FROM "conversation_handoffs"
        WHERE "tenantId" = ${tenantId} AND "createdAt" >= ${from} AND "createdAt" < ${to}
      ), leads AS (
        SELECT DISTINCT "conversationId" AS id FROM "ai_tool_execution_logs"
        WHERE "tenantId" = ${tenantId} AND "countedAsLead"
          AND "createdAt" >= ${from} AND "createdAt" < ${to}
      ), replies AS (
        SELECT "conversationId" AS id,
          BOOL_OR("sentByUserId" IS NULL AND "deliveryStatus" = 'SENT') AS bot,
          BOOL_OR("sentByUserId" IS NOT NULL) AS agent
        FROM "messages"
        WHERE "tenantId" = ${tenantId} AND "direction" = 'OUTBOUND'
          AND "createdAt" >= ${from} AND "createdAt" < ${to}
        GROUP BY 1
      ), outcome AS (
        SELECT CASE
          WHEN handed.id IS NOT NULL THEN 'handed_off'
          WHEN leads.id IS NOT NULL THEN 'lead'
          WHEN COALESCE(replies.bot, false) AND NOT COALESCE(replies.agent, false) THEN 'bot'
          ELSE 'other'
        END AS kind
        FROM convs
        LEFT JOIN handed ON handed.id = convs.id
        LEFT JOIN leads ON leads.id = convs.id
        LEFT JOIN replies ON replies.id = convs.id
      )
      SELECT
        COUNT(*) FILTER (WHERE kind = 'handed_off') AS handed_off,
        COUNT(*) FILTER (WHERE kind = 'lead') AS lead,
        COUNT(*) FILTER (WHERE kind = 'bot') AS bot,
        COUNT(*) FILTER (WHERE kind = 'other') AS other
      FROM outcome
    `);
    return {
      handedOff: toNumber(row?.handed_off),
      lead: toNumber(row?.lead),
      resolvedByBot: toNumber(row?.bot),
      other: toNumber(row?.other),
    };
  }

  async pipeline(
    tenantId: string,
    { from, to }: MetricsPeriod,
    lostStageIds: readonly string[],
  ): Promise<PipelineMetricsData> {
    const inPipeline = { tenantId, pipelineStageId: { not: null } } satisfies Prisma.ConversationWhereInput;
    const [current, entered, losses] = await Promise.all([
      this.prisma.conversation.groupBy({
        by: ['pipelineStageId'],
        where: inPipeline,
        _count: { _all: true },
        _sum: { dealValue: true },
      }),
      this.prisma.conversation.groupBy({
        by: ['pipelineStageId'],
        where: { ...inPipeline, stageChangedAt: { gte: from, lt: to } },
        _count: { _all: true },
        _sum: { dealValue: true },
      }),
      this.prisma.conversation.groupBy({
        by: ['lossReason'],
        where: { tenantId, pipelineStageId: { in: [...lostStageIds] }, stageChangedAt: { gte: from, lt: to } },
        _count: { _all: true },
      }),
    ]);
    return {
      current: toStageCounts(current),
      enteredInPeriod: toStageCounts(entered),
      lossReasons: losses.map((group) => ({ reason: group.lossReason, count: group._count._all })),
    };
  }

  async perChannel(tenantId: string, { from, to }: MetricsPeriod): Promise<readonly ChannelMetrics[]> {
    const rows = await this.prisma.$queryRaw<
      { channel: string; conversations: bigint; leads: bigint; median_seconds: number | null }[]
    >(Prisma.sql`
      WITH convs AS (
        SELECT c."channel", COUNT(DISTINCT m."conversationId") AS conversations
        FROM "messages" m JOIN "conversations" c ON c."id" = m."conversationId"
        WHERE m."tenantId" = ${tenantId} AND m."direction" = 'INBOUND'
          AND m."createdAt" >= ${from} AND m."createdAt" < ${to}
        GROUP BY c."channel"
      ), leads AS (
        SELECT c."channel", COUNT(*) AS leads
        FROM "ai_tool_execution_logs" l JOIN "conversations" c ON c."id" = l."conversationId"
        WHERE l."tenantId" = ${tenantId} AND l."countedAsLead"
          AND l."createdAt" >= ${from} AND l."createdAt" < ${to}
        GROUP BY c."channel"
      ), response AS (
        SELECT c."channel",
          percentile_cont(0.5) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM (o."createdAt" - i."createdAt"))) AS median_seconds
        FROM "messages" i
        JOIN "messages" o ON o."tenantId" = i."tenantId"
          AND o."inReplyToExternalMessageId" = i."externalMessageId"
          AND o."direction" = 'OUTBOUND'
        JOIN "conversations" c ON c."id" = i."conversationId"
        WHERE i."tenantId" = ${tenantId} AND i."direction" = 'INBOUND'
          AND i."createdAt" >= ${from} AND i."createdAt" < ${to}
        GROUP BY c."channel"
      )
      SELECT convs."channel"::text AS channel, convs.conversations,
             COALESCE(leads.leads, 0) AS leads, response.median_seconds
      FROM convs
      LEFT JOIN leads ON leads."channel" = convs."channel"
      LEFT JOIN response ON response."channel" = convs."channel"
      ORDER BY convs.conversations DESC
    `);
    return rows.map((row) => ({
      channel: row.channel as ChannelType,
      conversations: toNumber(row.conversations),
      leads: toNumber(row.leads),
      medianResponseSeconds: row.median_seconds === null ? null : Math.round(Number(row.median_seconds)),
    }));
  }
}
