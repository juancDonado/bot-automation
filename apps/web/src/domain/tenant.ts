import type { Channel } from './channel';
import type { SubscriptionStatus, SubscriptionSummary } from './subscription';

/** A row of the company list the platform admin sees. */
export interface TenantListItem {
  readonly id: string;
  readonly name: string;
  readonly isActive: boolean;
  readonly channels: readonly Channel[];
  readonly userCount: number;
  readonly conversationsLast30Days: number;
  /** Null: no subscription, the company never expires. */
  readonly subscription: SubscriptionSummary | null;
}

/** What only the platform admin sees and edits of a company. */
export interface TenantBotSettings {
  readonly aiSystemPrompt: string;
  readonly handoffWebhookUrl: string | null;
  /** The stored secret, masked; null when there is none. */
  readonly handoffWebhookSecretMasked: string | null;
}

/** A company as the signed-in user may see it. */
export interface TenantView {
  readonly id: string;
  readonly name: string;
  readonly isActive: boolean;
  readonly channels: readonly Channel[];
  /** Null for agents, and for companies without a subscription. */
  readonly subscription: SubscriptionSummary | null;
  /** Only for the platform admin. */
  readonly bot: TenantBotSettings | null;
}

/** Fields the platform admin can change; an absent one is left as it is. */
export interface TenantPatch {
  readonly name?: string;
  readonly isActive?: boolean;
  readonly aiSystemPrompt?: string;
  /** null removes the hand-off webhook. */
  readonly handoffWebhookUrl?: string | null;
  /** Empty or absent keeps the stored one. */
  readonly handoffWebhookSecret?: string;
}

export const MAX_AI_SYSTEM_PROMPT_LENGTH = 20_000;

/** Filters of the company list: everything, or one subscription state. */
export type TenantListFilter =
  'all' | SubscriptionStatus.EXPIRING | SubscriptionStatus.GRACE | SubscriptionStatus.EXPIRED;

export function matchesTenantFilter(tenant: TenantListItem, filter: TenantListFilter): boolean {
  return filter === 'all' || tenant.subscription?.status === filter;
}
