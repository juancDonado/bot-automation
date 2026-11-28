import type { CleanTagInput, ConversationTag } from '../conversation/conversation-tag';

/** A tag as stored: `aiDescription` left out = unchanged on update, none on create. */
export type ConversationTagData = CleanTagInput;

/** A company's tags and which conversations carry them. */
export interface ConversationTagRepositoryPort {
  /** The company's tags, by name, each with how many conversations carry it. */
  list(tenantId: string): Promise<readonly ConversationTag[]>;
  /** The company's tags the bot may apply (those with a description), by name. */
  listForAutoTagging(tenantId: string): Promise<readonly ConversationTag[]>;
  count(tenantId: string): Promise<number>;
  /** Throws TagNameTakenError when the company already has that name. */
  create(tenantId: string, data: ConversationTagData): Promise<ConversationTag>;
  /** Null when the company has no such tag; throws TagNameTakenError on a repeated name. */
  update(tenantId: string, tagId: string, data: ConversationTagData): Promise<ConversationTag | null>;
  /** False when the company has no such tag. Removing it takes it off every conversation. */
  remove(tenantId: string, tagId: string): Promise<boolean>;
  /**
   * Replaces the tags of a conversation (the caller checked both belong to the company). Tags that
   * stay keep who put them; new ones are the user's. A tag of the bot taken off is remembered so the
   * bot never puts it back; a tag put back by hand is no longer remembered. Answers the ids of the
   * tags it carries that the bot put.
   */
  setForConversation(conversationId: string, tagIds: readonly string[]): Promise<readonly string[]>;
  /** What auto-tagging needs to know of a conversation; null when it is gone. */
  autoTagState(conversationId: string): Promise<AutoTagState | null>;
  /**
   * Puts the tags on the conversation as the bot's (skipping those it already carries) and records
   * `at` as the last classification, together.
   */
  addBotTags(conversationId: string, tagIds: readonly string[], at: Date): Promise<void>;
  /** Ids of the company's conversations with activity since `since`, newest first, up to `limit`. */
  recentConversationIds(tenantId: string, since: Date, limit: number): Promise<readonly string[]>;
}

export interface AutoTagState {
  /** Last classification; null = never. */
  readonly autoTaggedAt: Date | null;
  /** Tags of the bot a person took off: never put back. */
  readonly dismissedTagIds: readonly string[];
}
