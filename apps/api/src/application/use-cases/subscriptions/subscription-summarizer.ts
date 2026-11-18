import { Inject, Injectable, Optional } from '@nestjs/common';
import type { Clock, SubscriptionSummary, SubscriptionTerms } from '../../../domain';
import { summarizeSubscription, systemClock } from '../../../domain';
import { CLOCK, SUBSCRIPTION_GRACE_DAYS } from '../../ports/injection-tokens';

/** Computes subscription summaries against the current time and the configured grace period. */
@Injectable()
export class SubscriptionSummarizer {
  constructor(
    @Inject(SUBSCRIPTION_GRACE_DAYS) readonly graceDays: number,
    @Optional() @Inject(CLOCK) private readonly clock: Clock = systemClock,
  ) {}

  now(): Date {
    return this.clock();
  }

  summarize(terms: SubscriptionTerms | null): SubscriptionSummary | null {
    return summarizeSubscription(terms, this.clock(), this.graceDays);
  }

  /** Replaces a record's stored terms with the computed summary. */
  withSummary<T extends { readonly subscription: SubscriptionTerms | null }>(
    record: T,
  ): Omit<T, 'subscription'> & { readonly subscription: SubscriptionSummary | null } {
    return { ...record, subscription: this.summarize(record.subscription) };
  }
}
