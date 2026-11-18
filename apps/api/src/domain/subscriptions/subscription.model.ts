/**
 * Money is kept as a decimal string ("49.90") end to end, so it is never
 * rounded through a binary float. Validated with MONEY_PATTERN.
 */
export const MONEY_PATTERN = /^\d{1,8}(\.\d{1,2})?$/;
/** ISO 4217 code, e.g. USD. */
export const CURRENCY_PATTERN = /^[A-Z]{3}$/;

export interface PlanInput {
  readonly name: string;
  readonly monthlyPrice: string;
  readonly currency: string;
  readonly description: string;
  readonly isActive: boolean;
}

export interface Plan extends PlanInput {
  readonly id: string;
}

export interface SubscriptionInput {
  readonly planId: string;
  readonly startsAt: Date;
  readonly expiresAt: Date;
  readonly notes: string;
}

/** A company's subscription as stored, with its plan's name. */
export interface TenantSubscription extends SubscriptionInput {
  readonly tenantId: string;
  readonly planName: string;
}

export interface PaymentInput {
  readonly amount: string;
  readonly currency: string;
  readonly paidAt: Date;
  readonly periodFrom: Date;
  readonly periodTo: Date;
  readonly note: string;
}

export interface Payment extends PaymentInput {
  readonly id: string;
  readonly tenantId: string;
  readonly recordedByUserId: string;
  readonly createdAt: Date;
}
