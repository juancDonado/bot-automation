import { addUtcMonth, formatUtcDay } from './dates';
import { can } from './permissions';
import type { SessionUser } from './user';

/** Computed by the backend from the expiry date; same values as its enum. */
export enum SubscriptionStatus {
  ACTIVE = 'ACTIVE',
  EXPIRING = 'EXPIRING',
  GRACE = 'GRACE',
  EXPIRED = 'EXPIRED',
}

export const SUBSCRIPTION_STATUS_LABEL: Readonly<Record<SubscriptionStatus, string>> = {
  [SubscriptionStatus.ACTIVE]: 'Al día',
  [SubscriptionStatus.EXPIRING]: 'Por vencer',
  [SubscriptionStatus.GRACE]: 'En gracia',
  [SubscriptionStatus.EXPIRED]: 'Vencida',
};

export interface SubscriptionSummary {
  readonly planName: string;
  readonly expiresAt: Date;
  readonly status: SubscriptionStatus;
  /** expiresAt + grace days: when the service is turned off if still unpaid. */
  readonly suspendsAt: Date;
}

export interface SubscriptionBanner {
  readonly tone: 'warning' | 'danger';
  readonly message: string;
}

/**
 * The notice an owner sees on every screen. Agents never see it, and the
 * platform admin follows expiries from the company list instead.
 */
export function subscriptionBanner(user: SessionUser, summary: SubscriptionSummary | null): SubscriptionBanner | null {
  if (!summary || user.tenantId === null || !can(user, 'subscription.read')) return null;
  switch (summary.status) {
    case SubscriptionStatus.EXPIRING:
      return { tone: 'warning', message: `Tu suscripción vence el ${formatUtcDay(summary.expiresAt)}` };
    case SubscriptionStatus.GRACE:
    case SubscriptionStatus.EXPIRED:
      return { tone: 'danger', message: `Tu servicio se suspenderá el ${formatUtcDay(summary.suspendsAt)}` };
    case SubscriptionStatus.ACTIVE:
      return null;
  }
}

/**
 * Period the "record payment" form proposes: from the current expiry (or
 * from today if it already passed) to one month later. `today` is the
 * calendar day of whoever records it, as a UTC day (see `todayIn`).
 */
export function defaultPaymentPeriod(expiresAt: Date, today: Date): { periodFrom: Date; periodTo: Date } {
  const periodFrom = expiresAt > today ? expiresAt : today;
  return { periodFrom, periodTo: addUtcMonth(periodFrom) };
}

/** A company's subscription as the platform admin edits it. */
export interface SubscriptionDetails {
  readonly planId: string;
  readonly planName: string;
  readonly startsAt: Date;
  readonly expiresAt: Date;
  readonly notes: string;
  readonly summary: SubscriptionSummary | null;
}

export interface SubscriptionInput {
  readonly planId: string;
  readonly startsAt: Date;
  readonly expiresAt: Date;
  readonly notes: string;
}

/** A payment received outside the platform and recorded by the admin. */
export interface PaymentInput {
  /** Decimal string, e.g. "49.90". */
  readonly amount: string;
  readonly currency: string;
  readonly paidAt: Date;
  readonly periodFrom: Date;
  readonly periodTo: Date;
  readonly note: string;
}

export interface Payment extends PaymentInput {
  readonly id: string;
  readonly createdAt: Date;
}
