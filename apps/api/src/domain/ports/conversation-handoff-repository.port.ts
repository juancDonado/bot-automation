/** History of hand-offs to a human, one entry per hand-off (portal metrics and the agent's context). */
export interface ConversationHandoffRepositoryPort {
  record(entry: { readonly tenantId: string; readonly conversationId: string; readonly reason: string }): Promise<void>;
}
