import type { Conversation } from '../conversation/conversation.entity';
import type { ConversationStatus } from '../conversation/conversation-status.enum';
import type { ChannelType } from '../messaging/message-channel.enum';

export interface ConversationRepositoryPort {
  findById(id: string): Promise<Conversation | null>;
  findByExternalId(
    tenantId: string,
    channel: ChannelType,
    externalConversationId: string,
  ): Promise<Conversation | null>;
  /** Most recently active first. */
  listByStatus(tenantId: string, status: ConversationStatus, limit: number): Promise<readonly Conversation[]>;
  /**
   * Creates the conversation, or moves an existing one's last activity and contact name only:
   * status and assignee change through the conditional writes below, so a stale copy can never
   * undo what a person or the bot did meanwhile.
   */
  save(conversation: Conversation): Promise<void>;
  /** Writes status + assignee only while the stored status is still expectedStatus. */
  transitionIf(conversation: Conversation, expectedStatus: ConversationStatus): Promise<boolean>;
  /**
   * Writes status + assignee only while the stored assignee is still
   * expectedAssigneeId; false when someone else changed it first.
   */
  assignIfUnchanged(conversation: Conversation, expectedAssigneeId: string | null): Promise<boolean>;
}
