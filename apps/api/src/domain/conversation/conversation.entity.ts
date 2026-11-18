import { DomainError } from '../errors/domain.error';
import type { ChannelType } from '../messaging/message-channel.enum';
import type { MessageParticipant } from '../messaging/message-participant.interface';
import { ConversationStatus } from './conversation-status.enum';

const ALLOWED_TRANSITIONS: Readonly<Record<ConversationStatus, readonly ConversationStatus[]>> = {
  [ConversationStatus.OPEN]: [
    ConversationStatus.WAITING_AI,
    ConversationStatus.WAITING_HUMAN,
    ConversationStatus.CLOSED,
  ],
  [ConversationStatus.WAITING_AI]: [
    ConversationStatus.OPEN,
    ConversationStatus.WAITING_HUMAN,
    ConversationStatus.CLOSED,
  ],
  [ConversationStatus.WAITING_HUMAN]: [
    ConversationStatus.OPEN,
    ConversationStatus.WAITING_AI,
    ConversationStatus.CLOSED,
  ],
  [ConversationStatus.CLOSED]: [ConversationStatus.ARCHIVED, ConversationStatus.OPEN],
  [ConversationStatus.ARCHIVED]: [],
};

export interface ConversationProps {
  readonly id: string;
  readonly tenantId: string;
  readonly channel: ChannelType;
  readonly externalConversationId: string;
  readonly contact: MessageParticipant;
  readonly status: ConversationStatus;
  readonly lastMessageAt: Date;
}

export class Conversation {
  private constructor(private readonly props: ConversationProps) {}

  static create(props: ConversationProps): Conversation {
    return new Conversation(props);
  }

  get id(): string {
    return this.props.id;
  }

  get tenantId(): string {
    return this.props.tenantId;
  }

  get channel(): ChannelType {
    return this.props.channel;
  }

  get externalConversationId(): string {
    return this.props.externalConversationId;
  }

  get contact(): MessageParticipant {
    return this.props.contact;
  }

  get status(): ConversationStatus {
    return this.props.status;
  }

  get lastMessageAt(): Date {
    return this.props.lastMessageAt;
  }

  /** True while a human agent owns the conversation: the bot must not reply. */
  get isAwaitingHuman(): boolean {
    return this.props.status === ConversationStatus.WAITING_HUMAN;
  }

  canTransitionTo(nextStatus: ConversationStatus): boolean {
    return ALLOWED_TRANSITIONS[this.props.status].includes(nextStatus);
  }

  transitionTo(nextStatus: ConversationStatus): Conversation {
    if (!this.canTransitionTo(nextStatus)) {
      throw new DomainError(`Illegal conversation transition: ${this.props.status} -> ${nextStatus}.`);
    }
    return new Conversation({ ...this.props, status: nextStatus });
  }

  withLastMessageAt(timestamp: Date): Conversation {
    return new Conversation({ ...this.props, lastMessageAt: timestamp });
  }
}
