import { Inject, Injectable } from '@nestjs/common';
import type { Payment, PaymentInput, SubscriptionRepositoryPort, User } from '../../../domain';
import { CURRENCY_PATTERN, DomainError, MONEY_PATTERN } from '../../../domain';
import { SubscriptionNotFoundError } from '../../errors/portal.errors';
import { SUBSCRIPTION_REPOSITORY_PORT } from '../../ports/injection-tokens';
import { SubscriptionSummarizer } from './subscription-summarizer';
import { type SubscriptionDetails, toSubscriptionDetails } from './subscription-view';

/**
 * Records a payment received outside the platform and moves the expiry to
 * the paid period's end. It never reactivates a deactivated company: that
 * stays the platform admin's decision (spec §4.7).
 */
@Injectable()
export class RecordPaymentUseCase {
  constructor(
    @Inject(SUBSCRIPTION_REPOSITORY_PORT) private readonly subscriptions: SubscriptionRepositoryPort,
    private readonly summarizer: SubscriptionSummarizer,
  ) {}

  async execute(
    actor: User,
    tenantId: string,
    input: PaymentInput,
  ): Promise<SubscriptionDetails & { readonly payment: Payment }> {
    if (input.periodTo <= input.periodFrom)
      throw new DomainError('END_BEFORE_START', 'periodTo must be after periodFrom.');
    if (!MONEY_PATTERN.test(input.amount))
      throw new DomainError('INVALID_INPUT', 'amount must be an amount like 49.90.');
    if (!CURRENCY_PATTERN.test(input.currency))
      throw new DomainError('INVALID_INPUT', 'currency must be a 3-letter ISO code.');
    const current = await this.subscriptions.find(tenantId);
    if (!current) throw new SubscriptionNotFoundError(tenantId);

    // A payment for an older period (recorded late) never moves the expiry back.
    const expiresAt = input.periodTo > current.expiresAt ? input.periodTo : current.expiresAt;
    const payment = await this.subscriptions.recordPayment(tenantId, input, actor.id, expiresAt);
    const updated = await this.subscriptions.find(tenantId);
    if (!updated) throw new SubscriptionNotFoundError(tenantId);
    return { ...toSubscriptionDetails(updated, this.summarizer), payment };
  }
}
