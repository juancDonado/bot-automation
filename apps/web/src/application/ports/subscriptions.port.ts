import type { Payment, PaymentInput, SubscriptionDetails, SubscriptionInput } from '@/domain/subscription';

export interface SubscriptionOverview {
  /** Null: the company has no subscription and never expires. */
  readonly subscription: SubscriptionDetails | null;
  /** Newest first. */
  readonly payments: readonly Payment[];
}

export interface SubscriptionsPort {
  overview(tenantId: string): Promise<SubscriptionOverview>;
  /** Creates or replaces the company's subscription. */
  set(tenantId: string, input: SubscriptionInput): Promise<SubscriptionDetails>;
  /** Records the payment and moves the expiry; never reactivates the company. */
  recordPayment(tenantId: string, input: PaymentInput): Promise<SubscriptionDetails>;
}
