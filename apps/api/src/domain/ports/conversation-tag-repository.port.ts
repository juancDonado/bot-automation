import type { ConversationTag, TagColor } from '../conversation/conversation-tag';

export interface ConversationTagData {
  readonly name: string;
  readonly color: TagColor;
}

/** A company's tags and which conversations carry them. */
export interface ConversationTagRepositoryPort {
  /** The company's tags, by name. */
  list(tenantId: string): Promise<readonly ConversationTag[]>;
  count(tenantId: string): Promise<number>;
  /** Throws TagNameTakenError when the company already has that name. */
  create(tenantId: string, data: ConversationTagData): Promise<ConversationTag>;
  /** Null when the company has no such tag; throws TagNameTakenError on a repeated name. */
  update(tenantId: string, tagId: string, data: ConversationTagData): Promise<ConversationTag | null>;
  /** False when the company has no such tag. Removing it takes it off every conversation. */
  remove(tenantId: string, tagId: string): Promise<boolean>;
  /** Replaces the tags of a conversation (the caller checked both belong to the company). */
  setForConversation(conversationId: string, tagIds: readonly string[]): Promise<void>;
}
