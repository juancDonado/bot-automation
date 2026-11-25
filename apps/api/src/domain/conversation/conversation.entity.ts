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
  /** Person of the tenant attending it from the portal; null/absent = nobody. */
  readonly assignedUserId?: string | null;
  readonly assignedAt?: Date | null;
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

  get assignedUserId(): string | null {
    return this.props.assignedUserId ?? null;
  }

  get assignedAt(): Date | null {
    return this.props.assignedAt ?? null;
  }

  isAssignedTo(userId: string): boolean {
    return this.assignedUserId === userId;
  }

  /** Hands the conversation to a person: the bot stops answering (WAITING_HUMAN). */
  assignTo(userId: string, at: Date): Conversation {
    const withHuman = this.isAwaitingHuman ? this : this.transitionTo(ConversationStatus.WAITING_HUMAN);
    return new Conversation({ ...withHuman.props, assignedUserId: userId, assignedAt: at });
  }

  unassign(): Conversation {
    return new Conversation({ ...this.props, assignedUserId: null, assignedAt: null });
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
      throw new DomainError('INVALID_INPUT', `Illegal conversation transition: ${this.props.status} -> ${nextStatus}.`);
    }
    return new Conversation({ ...this.props, status: nextStatus });
  }

  withLastMessageAt(timestamp: Date): Conversation {
    return new Conversation({ ...this.props, lastMessageAt: timestamp });
  }
}
