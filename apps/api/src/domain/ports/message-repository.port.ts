import type { NormalizedMessage } from '../messaging/normalized-message.interface';
import type { SendMessageResult } from '../messaging/outbound-message.interface';

export interface MessageRepositoryPort {
  /** Upserts by (tenantId, externalMessageId). */
  save(message: NormalizedMessage): Promise<void>;
  listByConversation(conversationId: string, limit: number): Promise<readonly NormalizedMessage[]>;
  /** The bot reply (PENDING or SENT) already generated for an inbound message, if any. */
  findReplyTo(tenantId: string, inboundExternalMessageId: string): Promise<NormalizedMessage | null>;
  /** Flips a PENDING reply to SENT with the id and time the channel assigned. */
  markSent(tenantId: string, messageId: string, result: SendMessageResult): Promise<void>;
  /** Removes a PENDING message nobody will resend (a person's message the channel rejected). */
  discard(tenantId: string, messageId: string): Promise<void>;
}
