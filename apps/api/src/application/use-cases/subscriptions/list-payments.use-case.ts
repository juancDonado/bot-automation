import { Inject, Injectable } from '@nestjs/common';
import type { Payment, SubscriptionRepositoryPort } from '../../../domain';
import { SUBSCRIPTION_REPOSITORY_PORT } from '../../ports/injection-tokens';
import { SubscriptionSummarizer } from './subscription-summarizer';
import { type SubscriptionDetails, toSubscriptionDetails } from './subscription-view';

/** A company's subscription (if any) and its payment history, newest first. */
@Injectable()
export class ListPaymentsUseCase {
  constructor(
    @Inject(SUBSCRIPTION_REPOSITORY_PORT) private readonly subscriptions: SubscriptionRepositoryPort,
    private readonly summarizer: SubscriptionSummarizer,
  ) {}

  async execute(tenantId: string): Promise<{ subscription: SubscriptionDetails | null; payments: readonly Payment[] }> {
    const stored = await this.subscriptions.find(tenantId);
    return {
      subscription: stored ? toSubscriptionDetails(stored, this.summarizer) : null,
      payments: await this.subscriptions.listPayments(tenantId),
    };
  }
}
