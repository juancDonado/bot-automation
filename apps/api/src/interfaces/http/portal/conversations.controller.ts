import { Body, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import {
  CountPortalConversationsUseCase,
  GetPortalConversationUseCase,
  ListPortalConversationsUseCase,
  PortalInboxUseCase,
  RequestConversationSummaryUseCase,
  SuggestReplyUseCase,
  type InboxActor,
} from '../../../application';
import type {
  ConversationContactProfile,
  ConversationCounts,
  ConversationDetail,
  ConversationSummary,
  ConversationSummaryRecord,
  ConversationTimelineItem,
  NormalizedMessage,
  User,
} from '../../../domain';
import { ChannelType, ConversationStatus, MessageDeliveryStatus } from '../../../domain';
import { CurrentUser } from './current-user.decorator';
import { parseInput } from './parse-input.util';
import { PortalAccess, PortalController } from './portal-access.decorator';

const MAX_REPLY_LENGTH = 4096;

const listQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  status: z.nativeEnum(ConversationStatus).optional(),
  channel: z.nativeEnum(ChannelType).optional(),
  tagId: z.string().min(1).max(100).optional(),
  onlyLeads: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
  view: z.enum(['all', 'unassigned', 'mine']).optional(),
  sort: z.enum(['newest', 'oldest']).optional(),
  cursor: z.string().max(200).optional(),
  limit: z.coerce.number().int().optional(),
});

const replySchema = z.object({ text: z.string().trim().min(1).max(MAX_REPLY_LENGTH) });
const templateSchema = z
  .object({
    name: z.string().trim().min(1).max(512),
    language: z.string().trim().min(2).max(15),
    parameters: z.record(z.string().max(MAX_REPLY_LENGTH)).default({}),
  })
  .strict();

type PipelineView = Omit<NonNullable<ConversationSummary['pipeline']>, 'stageChangedAt'> & {
  readonly stageChangedAt: string | null;
};
type ConversationView = Omit<ConversationSummary, 'lastMessageAt' | 'pipeline'> & {
  readonly lastMessageAt: string;
  readonly pipeline: PipelineView | null;
};
type DetailConversationView = ConversationView & { readonly replyWindowEndsAt: string | null };
type TimelineView = Omit<ConversationTimelineItem, 'at'> & { readonly at: string };
type SummaryView = {
  readonly text: string;
  readonly trigger: ConversationSummaryRecord['trigger'];
  readonly requestedByName: string | null;
  readonly at: string;
};
type ContactProfileView = Omit<ConversationContactProfile, 'firstContactAt' | 'latestLead'> & {
  readonly firstContactAt: string;
  readonly latestLead: (Omit<NonNullable<ConversationContactProfile['latestLead']>, 'at'> & { at: string }) | null;
};
type DetailView = { conversation: DetailConversationView; timeline: TimelineView[]; summary: SummaryView | null };

function toSummaryView(record: ConversationSummaryRecord): SummaryView {
  return {
    text: record.text,
    trigger: record.trigger,
    requestedByName: record.requestedByName,
    at: record.at.toISOString(),
  };
}

function toConversationView(summary: ConversationSummary): ConversationView {
  return {
    ...summary,
    lastMessageAt: summary.lastMessageAt.toISOString(),
    pipeline: summary.pipeline
      ? { ...summary.pipeline, stageChangedAt: summary.pipeline.stageChangedAt?.toISOString() ?? null }
      : null,
  };
}

function toTimelineView(item: ConversationTimelineItem): TimelineView {
  return { ...item, at: item.at.toISOString() };
}

function toDetailView(detail: ConversationDetail): DetailView {
  return {
    conversation: {
      ...toConversationView(detail.summary),
      replyWindowEndsAt: detail.replyWindowEndsAt?.toISOString() ?? null,
    },
    timeline: detail.timeline.map(toTimelineView),
    summary: detail.aiSummary ? toSummaryView(detail.aiSummary) : null,
  };
}

function toContactProfileView(profile: ConversationContactProfile): ContactProfileView {
  return {
    ...profile,
    firstContactAt: profile.firstContactAt.toISOString(),
    latestLead: profile.latestLead ? { ...profile.latestLead, at: profile.latestLead.at.toISOString() } : null,
  };
}

function actorOf(user: User): InboxActor {
  return { userId: user.id, name: user.name };
}

/** A message the portal user just sent, shaped like a timeline entry. */
function toSentMessageView(message: NormalizedMessage, author: InboxActor): TimelineView {
  return toTimelineView({
    kind: 'message',
    id: message.id,
    direction: message.direction,
    content: message.content,
    deliveryStatus: message.deliveryStatus ?? MessageDeliveryStatus.SENT,
    sentBy: { name: author.name },
    at: message.timestamp,
  });
}

/** A tenant's conversations and its human inbox (owners, agents and the platform admin). */
@PortalController('portal/tenants/:tenantId/conversations')
export class ConversationsController {
  constructor(
    private readonly listConversations: ListPortalConversationsUseCase,
    private readonly getConversation: GetPortalConversationUseCase,
    private readonly inbox: PortalInboxUseCase,
    private readonly countConversations: CountPortalConversationsUseCase,
    private readonly requestSummary: RequestConversationSummaryUseCase,
    private readonly suggest: SuggestReplyUseCase,
  ) {}

  @Get()
  @PortalAccess('conversations.read')
  async list(
    @Param('tenantId') tenantId: string,
    @Query() query: unknown,
    @CurrentUser() user: User,
  ): Promise<{ conversations: ConversationView[]; nextCursor: string | null }> {
    const parsed = Object.fromEntries(
      Object.entries(parseInput(listQuerySchema, query)).filter(([, value]) => value !== undefined),
    );
    const filter = parsed.view === undefined ? parsed : { ...parsed, viewerUserId: user.id };
    const page = await this.listConversations.execute(tenantId, filter);
    return { conversations: page.items.map(toConversationView), nextCursor: page.nextCursor };
  }

  // Declared before ':conversationId' so "counts" is not read as an id.
  @Get('counts')
  @PortalAccess('conversations.read')
  counts(@Param('tenantId') tenantId: string, @CurrentUser() user: User): Promise<ConversationCounts> {
    return this.countConversations.execute(tenantId, user.id);
  }

  @Get(':conversationId')
  @PortalAccess('conversations.read')
  async detail(
    @Param('tenantId') tenantId: string,
    @Param('conversationId') conversationId: string,
  ): Promise<DetailView> {
    return toDetailView(await this.getConversation.execute(tenantId, conversationId));
  }

  @Get(':conversationId/contact')
  @PortalAccess('conversations.read')
  async contact(
    @Param('tenantId') tenantId: string,
    @Param('conversationId') conversationId: string,
  ): Promise<{ contact: ContactProfileView }> {
    return { contact: toContactProfileView(await this.getConversation.contactProfile(tenantId, conversationId)) };
  }

  @Post(':conversationId/take')
  @HttpCode(200)
  @PortalAccess('conversations.reply')
  async take(
    @Param('tenantId') tenantId: string,
    @Param('conversationId') conversationId: string,
    @CurrentUser() user: User,
  ): Promise<DetailView> {
    return toDetailView(await this.inbox.take(tenantId, conversationId, actorOf(user)));
  }

  @Post(':conversationId/messages')
  @PortalAccess('conversations.reply')
  async reply(
    @Param('tenantId') tenantId: string,
    @Param('conversationId') conversationId: string,
    @Body() body: unknown,
    @CurrentUser() user: User,
  ): Promise<{ message: TimelineView }> {
    const { text } = parseInput(replySchema, body);
    const actor = actorOf(user);
    const message = await this.inbox.reply(tenantId, conversationId, actor, text);
    return { message: toSentMessageView(message, actor) };
  }

  @Post(':conversationId/template')
  @PortalAccess('conversations.reply')
  async sendTemplate(
    @Param('tenantId') tenantId: string,
    @Param('conversationId') conversationId: string,
    @Body() body: unknown,
    @CurrentUser() user: User,
  ): Promise<{ message: TimelineView }> {
    const choice = parseInput(templateSchema, body);
    const actor = actorOf(user);
    const message = await this.inbox.sendTemplate(tenantId, conversationId, actor, choice);
    return { message: toSentMessageView(message, actor) };
  }

  @Post(':conversationId/summary')
  @HttpCode(200)
  @PortalAccess('conversations.reply')
  async summarize(
    @Param('tenantId') tenantId: string,
    @Param('conversationId') conversationId: string,
    @CurrentUser() user: User,
  ): Promise<{ summary: SummaryView }> {
    return { summary: toSummaryView(await this.requestSummary.execute(tenantId, conversationId, actorOf(user))) };
  }

  /** A draft for the reply box: never sent, never runs tools. */
  @Post(':conversationId/suggest-reply')
  @HttpCode(200)
  @PortalAccess('conversations.reply')
  async suggestReply(
    @Param('tenantId') tenantId: string,
    @Param('conversationId') conversationId: string,
  ): Promise<{ text: string }> {
    return { text: await this.suggest.execute(tenantId, conversationId) };
  }

  @Post(':conversationId/release')
  @HttpCode(200)
  @PortalAccess('conversations.reply')
  async release(
    @Param('tenantId') tenantId: string,
    @Param('conversationId') conversationId: string,
    @CurrentUser() user: User,
  ): Promise<DetailView> {
    return toDetailView(await this.inbox.release(tenantId, conversationId, actorOf(user)));
  }
}
