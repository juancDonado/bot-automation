import type { SubscriptionSummary, TenantSubscription } from '../../../domain';
import type { SubscriptionSummarizer } from './subscription-summarizer';

/** A company's subscription as the platform admin edits it, plus its computed status. */
export interface SubscriptionDetails {
  readonly planId: string;
  readonly planName: string;
  readonly startsAt: string;
  readonly expiresAt: string;
  readonly notes: string;
  readonly subscription: SubscriptionSummary | null;
}

export function toSubscriptionDetails(
  stored: TenantSubscription,
  summarizer: SubscriptionSummarizer,
): SubscriptionDetails {
  return {
    planId: stored.planId,
    planName: stored.planName,
    startsAt: stored.startsAt.toISOString(),
    expiresAt: stored.expiresAt.toISOString(),
    notes: stored.notes,
    subscription: summarizer.summarize(stored),
  };
}
