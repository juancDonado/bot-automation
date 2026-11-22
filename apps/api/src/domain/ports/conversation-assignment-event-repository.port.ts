import type { AssignmentEventType } from '../conversation/assignment-event-type.enum';

export interface ConversationAssignmentEvent {
  readonly tenantId: string;
  readonly conversationId: string;
  readonly type: AssignmentEventType;
  readonly actorUserId: string;
  readonly actorName: string;
  /** Previous assignee's name (TRANSFERRED only). */
  readonly fromName: string | null;
  readonly at: Date;
}

/** Who took, transferred or released a conversation (portal chat marks). */
export interface ConversationAssignmentEventRepositoryPort {
  save(event: ConversationAssignmentEvent): Promise<void>;
}
