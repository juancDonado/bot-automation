import type { AssignmentCandidate } from '../conversation/auto-assignment';

/** A company's automatic assignment: its switch, and who can get conversations right now. */
export interface AutoAssignmentQueryPort {
  /** Whether the company turned automatic assignment on. */
  isEnabled(tenantId: string): Promise<boolean>;
  /** Turns automatic assignment on or off for the company. */
  setEnabled(tenantId: string, enabled: boolean): Promise<void>;
  /** Active owners and agents of the company who marked themselves available, with their load. */
  candidates(tenantId: string): Promise<AssignmentCandidate[]>;
}
