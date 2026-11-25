import type { WeeklyHours } from '../tenant/business-hours';

/** The hours of a company as its owner edits them. */
export interface BusinessHoursSettings {
  readonly timeZone: string;
  /** Null = no schedule: always open, no out-of-hours message. */
  readonly weekly: WeeklyHours | null;
  /** Null = the default text. */
  readonly outOfHoursMessage: string | null;
}

export interface BusinessHoursRepositoryPort {
  /** Null when the company does not exist. */
  find(tenantId: string): Promise<BusinessHoursSettings | null>;
  save(tenantId: string, settings: BusinessHoursSettings): Promise<void>;
}
