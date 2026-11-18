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
  save(conversation: Conversation): Promise<void>;
}
