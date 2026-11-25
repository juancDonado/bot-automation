/** Someone of the company who can receive conversations right now. */
export interface AssignmentCandidate {
  readonly userId: string;
  readonly name: string;
  /** Conversations waiting for a human that this person holds. */
  readonly openConversations: number;
  /** When this person last got a conversation (taken or assigned); null = never. */
  readonly lastAssignedAt: Date | null;
}

/**
 * Who gets a conversation the bot hands off: the fewest open conversations; on a tie, whoever got
 * one longest ago (never first); then by name, so the choice never depends on the list's order.
 */
export function pickAssignee(candidates: readonly AssignmentCandidate[]): AssignmentCandidate | null {
  const sorted = [...candidates].sort(
    (a, b) =>
      a.openConversations - b.openConversations ||
      (a.lastAssignedAt?.getTime() ?? 0) - (b.lastAssignedAt?.getTime() ?? 0) ||
      a.name.localeCompare(b.name, 'es'),
  );
  return sorted[0] ?? null;
}
