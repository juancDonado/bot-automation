/** What happened to a conversation's assignee (shown as marks in the portal chat). */
export enum AssignmentEventType {
  TAKEN = 'TAKEN',
  TRANSFERRED = 'TRANSFERRED',
  RELEASED = 'RELEASED',
  /** The bot handed it off and the company's automatic assignment gave it to someone. */
  AUTO_ASSIGNED = 'AUTO_ASSIGNED',
}
