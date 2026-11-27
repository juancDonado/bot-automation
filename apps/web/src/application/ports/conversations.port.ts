import type {
  ContactProfile,
  ConversationCounts,
  ConversationFilter,
  ConversationSummary,
  ConversationSummaryView,
  TimelineItem,
} from '@/domain/conversation';
import type { TemplateChoice } from '@/domain/message-template';
import type { ConversationTag } from '@/domain/tag';

export interface ConversationPage {
  readonly items: readonly ConversationSummary[];
  /** Pass it back to get the next page; null on the last one. */
  readonly nextCursor: string | null;
}

export interface ConversationDetail {
  readonly conversation: ConversationSummary;
  readonly timeline: readonly TimelineItem[];
  /** Last customer message + 24 h; null when the customer never wrote. */
  readonly replyWindowEndsAt: Date | null;
  /** Newest AI summary, if any. */
  readonly summary: ConversationSummaryView | null;
}

export interface ConversationsPort {
  list(tenantId: string, filter: ConversationFilter, cursor?: string): Promise<ConversationPage>;
  detail(tenantId: string, conversationId: string): Promise<ConversationDetail>;
  counts(tenantId: string): Promise<ConversationCounts>;
  /** Who the customer is: first contact, messages and the data of their newest lead. */
  contact(tenantId: string, conversationId: string): Promise<ContactProfile>;
  /** Assigns it to the signed-in user (the bot goes quiet). */
  take(tenantId: string, conversationId: string): Promise<ConversationDetail>;
  /** Sends text to the customer in the signed-in user's name. */
  reply(tenantId: string, conversationId: string, text: string): Promise<TimelineItem>;
  /** Gives it back to the bot. */
  release(tenantId: string, conversationId: string): Promise<ConversationDetail>;
  /** Replaces the tags the conversation carries; answers them by name. */
  setTags(tenantId: string, conversationId: string, tagIds: readonly string[]): Promise<readonly ConversationTag[]>;
  /** Retakes a WhatsApp conversation whose 24 h window is over with an approved template, in my name. */
  sendTemplate(tenantId: string, conversationId: string, choice: TemplateChoice): Promise<TimelineItem>;
  /** A fresh AI summary (one from the last minute is returned as is). */
  summarize(tenantId: string, conversationId: string): Promise<ConversationSummaryView>;
  /** An AI draft of the next reply (never sent; the agent edits and sends it). */
  suggestReply(tenantId: string, conversationId: string): Promise<string>;
}
