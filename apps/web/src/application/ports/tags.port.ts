import type { ConversationTag, TagInput } from '@/domain/tag';

/** The company's tags: everyone sees them, the owner defines them. */
export interface TagsPort {
  list(tenantId: string): Promise<readonly ConversationTag[]>;
  create(tenantId: string, input: TagInput): Promise<ConversationTag>;
  update(tenantId: string, tagId: string, input: TagInput): Promise<ConversationTag>;
  remove(tenantId: string, tagId: string): Promise<void>;
  /** Queues the company's recent conversations for the bot to tag; answers how many. */
  autoTagExisting(tenantId: string): Promise<{ queued: number }>;
}
