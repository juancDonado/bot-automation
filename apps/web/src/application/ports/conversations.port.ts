import type { ConversationFilter, ConversationSummary, TimelineItem } from '@/domain/conversation';

export interface ConversationPage {
  readonly items: readonly ConversationSummary[];
  /** Pass it back to get the next page; null on the last one. */
  readonly nextCursor: string | null;
}

export interface ConversationDetail {
  readonly conversation: ConversationSummary;
  readonly timeline: readonly TimelineItem[];
}

export interface ConversationsPort {
  list(tenantId: string, filter: ConversationFilter, cursor?: string): Promise<ConversationPage>;
  detail(tenantId: string, conversationId: string): Promise<ConversationDetail>;
}
