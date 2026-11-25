/** A company's automatic assignment as its owner sees it. */
export interface AutoAssignmentSettings {
  readonly enabled: boolean;
  /** Names of the members on shift right now: who could get the next conversation. */
  readonly availableNow: readonly string[];
}
