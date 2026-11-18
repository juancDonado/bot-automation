import { Get, Param, Query } from '@nestjs/common';
import { z } from 'zod';
import { GetPortalConversationUseCase, ListPortalConversationsUseCase } from '../../../application';
import type { ConversationSummary, ConversationTimelineItem } from '../../../domain';
import { ChannelType, ConversationStatus } from '../../../domain';
import { parseInput } from './parse-input.util';
import { PortalAccess, PortalController } from './portal-access.decorator';

const listQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  status: z.nativeEnum(ConversationStatus).optional(),
  channel: z.nativeEnum(ChannelType).optional(),
  onlyLeads: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
  cursor: z.string().max(200).optional(),
  limit: z.coerce.number().int().optional(),
});

type ConversationView = Omit<ConversationSummary, 'lastMessageAt'> & { readonly lastMessageAt: string };
type TimelineView = Omit<ConversationTimelineItem, 'at'> & { readonly at: string };

function toConversationView(summary: ConversationSummary): ConversationView {
  return { ...summary, lastMessageAt: summary.lastMessageAt.toISOString() };
}

function toTimelineView(item: ConversationTimelineItem): TimelineView {
  return { ...item, at: item.at.toISOString() };
}

/** Read-only view of a tenant's conversations (owners, agents and the platform admin). */
@PortalController('portal/tenants/:tenantId/conversations')
export class ConversationsController {
  constructor(
    private readonly listConversations: ListPortalConversationsUseCase,
    private readonly getConversation: GetPortalConversationUseCase,
  ) {}

  @Get()
  @PortalAccess('conversations.read')
  async list(
    @Param('tenantId') tenantId: string,
    @Query() query: unknown,
  ): Promise<{ conversations: ConversationView[]; nextCursor: string | null }> {
    const filter = Object.fromEntries(
      Object.entries(parseInput(listQuerySchema, query)).filter(([, value]) => value !== undefined),
    );
    const page = await this.listConversations.execute(tenantId, filter);
    return { conversations: page.items.map(toConversationView), nextCursor: page.nextCursor };
  }

  @Get(':conversationId')
  @PortalAccess('conversations.read')
  async detail(
    @Param('tenantId') tenantId: string,
    @Param('conversationId') conversationId: string,
  ): Promise<{ conversation: ConversationView; timeline: TimelineView[] }> {
    const detail = await this.getConversation.execute(tenantId, conversationId);
    return { conversation: toConversationView(detail.summary), timeline: detail.timeline.map(toTimelineView) };
  }
}
