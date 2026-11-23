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
  /** The text is the bot's Markdown: the channel adapts it to its own formatting. A person's text goes as typed. */
  readonly formatMarkdown?: boolean;
}

export interface SendMessageResult {
  readonly externalMessageId: string;
  readonly sentAt: Date;
}
