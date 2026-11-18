/** Derived from the expiry date; never stored (design spec §4.7). */
export enum SubscriptionStatus {
  /** More than `warnDays` before expiry. */
  ACTIVE = 'ACTIVE',
  /** `warnDays` or less before expiry: the owner sees a notice. */
  EXPIRING = 'EXPIRING',
  /** Expired, still inside the grace period: the service still works. */
  GRACE = 'GRACE',
  /** Grace period over: the daily job deactivates the company. */
  EXPIRED = 'EXPIRED',
}

export const DEFAULT_SUBSCRIPTION_GRACE_DAYS = 10;
export const SUBSCRIPTION_WARN_DAYS = 7;

const DAY_MS = 24 * 60 * 60 * 1000;

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

export function subscriptionStatusAt(
  expiresAt: Date,
  now: Date,
  graceDays: number,
  warnDays = SUBSCRIPTION_WARN_DAYS,
): SubscriptionStatus {
  if (now >= addDays(expiresAt, graceDays)) return SubscriptionStatus.EXPIRED;
  if (now >= expiresAt) return SubscriptionStatus.GRACE;
  if (now >= addDays(expiresAt, -warnDays)) return SubscriptionStatus.EXPIRING;
  return SubscriptionStatus.ACTIVE;
}

/** The plan and expiry a summary is computed from. */
export interface SubscriptionTerms {
  readonly planName: string;
  readonly expiresAt: Date;
}

/** What the portal shows of a company's subscription. */
export interface SubscriptionSummary {
  readonly planName: string;
  readonly expiresAt: string;
  readonly status: SubscriptionStatus;
  /** expiresAt + grace days: when the service is turned off if still unpaid. */
  readonly suspendsAt: string;
}

/** Null terms (no subscription) → null: that company never expires. */
export function summarizeSubscription(
  terms: SubscriptionTerms | null,
  now: Date,
  graceDays: number,
): SubscriptionSummary | null {
  if (!terms) return null;
  return {
    planName: terms.planName,
    expiresAt: terms.expiresAt.toISOString(),
    status: subscriptionStatusAt(terms.expiresAt, now, graceDays),
    suspendsAt: addDays(terms.expiresAt, graceDays).toISOString(),
  };
}
