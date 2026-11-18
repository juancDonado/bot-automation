/** History of hand-offs to a human, one entry per hand-off (portal metrics). */
export interface ConversationHandoffRepositoryPort {
  record(entry: { readonly tenantId: string; readonly conversationId: string }): Promise<void>;
}
