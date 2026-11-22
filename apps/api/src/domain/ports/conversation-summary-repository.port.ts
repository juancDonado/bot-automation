import type { ConversationSummaryRecord } from '../conversation/conversation-summary';

export interface ConversationSummaryRepositoryPort {
  save(record: ConversationSummaryRecord): Promise<void>;
  /** Newest summary of the conversation in that tenant, if any. */
  latest(tenantId: string, conversationId: string): Promise<ConversationSummaryRecord | null>;
}
