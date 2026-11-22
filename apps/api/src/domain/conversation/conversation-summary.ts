/** Why a summary was made: the bot handed the conversation off, or a person asked for it. */
export type SummaryTrigger = 'HANDOFF' | 'MANUAL';

/** An AI summary of a conversation for whoever attends it from the portal. */
export interface ConversationSummaryRecord {
  readonly tenantId: string;
  readonly conversationId: string;
  readonly text: string;
  readonly trigger: SummaryTrigger;
  readonly requestedByUserId: string | null;
  readonly requestedByName: string | null;
  readonly at: Date;
}
