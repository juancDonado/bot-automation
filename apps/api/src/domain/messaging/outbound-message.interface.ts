import type { ChannelType } from './message-channel.enum';
import type { MessageContent } from './message-content.type';
import type { MessageParticipant } from './message-participant.interface';

export interface OutboundMessage {
  readonly tenantId: string;
  readonly channel: ChannelType;
  readonly externalConversationId: string;
  readonly recipient: MessageParticipant;
  readonly content: MessageContent;
  readonly inReplyToExternalMessageId?: string;
}

export interface SendMessageResult {
  readonly externalMessageId: string;
  readonly sentAt: Date;
}
