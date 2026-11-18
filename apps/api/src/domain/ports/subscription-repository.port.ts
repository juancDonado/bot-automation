import type { Payment, PaymentInput, SubscriptionInput, TenantSubscription } from '../subscriptions/subscription.model';

export interface SubscriptionRepositoryPort {
  find(tenantId: string): Promise<TenantSubscription | null>;
  /** Creates or replaces the company's subscription. */
  upsert(tenantId: string, input: SubscriptionInput): Promise<TenantSubscription>;
  /** Newest payment first. */
  listPayments(tenantId: string): Promise<readonly Payment[]>;
  /** In one transaction: stores the payment and sets the subscription's expiresAt. */
  recordPayment(tenantId: string, payment: PaymentInput, recordedByUserId: string, expiresAt: Date): Promise<Payment>;
  /** Active companies whose subscription expired before `expiredBefore` (for the daily job). */
  findActiveTenantsExpiredBefore(expiredBefore: Date): Promise<readonly TenantSubscription[]>;
}
