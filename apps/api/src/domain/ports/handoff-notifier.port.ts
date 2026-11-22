import type { ChannelType } from '../messaging/message-channel.enum';
import type { MessageContent } from '../messaging/message-content.type';
import type { MessageParticipant } from '../messaging/message-participant.interface';

interface HandoffEventBase {
  readonly tenantId: string;
  readonly conversationId: string;
  readonly channel: ChannelType;
  readonly contact: MessageParticipant;
}

/** The conversation was just handed to a human agent; the bot stops answering. */
export interface ConversationEscalatedEvent extends HandoffEventBase {
  readonly type: 'conversation.escalated';
  readonly reason: string;
}

/** The customer wrote while a human agent owns the conversation. */
export interface CustomerMessageWhileWaitingEvent extends HandoffEventBase {
  readonly type: 'conversation.message_received';
  readonly externalMessageId: string;
  readonly content: MessageContent;
}

/** The AI summary of a handed-off conversation is ready. */
export interface ConversationSummarizedEvent extends HandoffEventBase {
  readonly type: 'conversation.summarized';
  readonly summary: string;
}

export type HandoffEvent = ConversationEscalatedEvent | CustomerMessageWhileWaitingEvent | ConversationSummarizedEvent;

/**
 * Tells the business that a conversation needs (or still has) a human.
 * Best effort: implementations never throw, so a notification failure can
 * never make the inbound job retry (and re-run the AI and its tools). The
 * conversations waiting for a human can always be listed through the admin API.
 */
export interface HandoffNotifierPort {
  notify(event: HandoffEvent): Promise<void>;
}
