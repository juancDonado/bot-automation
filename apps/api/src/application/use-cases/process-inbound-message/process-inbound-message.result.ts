export type ProcessInboundMessageOutcome = 'REPLIED' | 'NO_ACTION' | 'ESCALATED' | 'AWAITING_HUMAN';

export interface ProcessInboundMessageResult {
  readonly conversationId: string;
  readonly outcome: ProcessInboundMessageOutcome;
  readonly reason?: string;
}
