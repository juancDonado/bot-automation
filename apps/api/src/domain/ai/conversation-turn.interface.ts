export type ConversationTurnRole = 'USER' | 'ASSISTANT' | 'TOOL' | 'SYSTEM';

export interface ConversationTurn {
  readonly role: ConversationTurnRole;
  readonly content: string;
  readonly toolCallId?: string;
}
