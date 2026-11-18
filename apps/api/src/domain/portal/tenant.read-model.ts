import type { ChannelType } from '../messaging/message-channel.enum';
import type { SubscriptionSummary, SubscriptionTerms } from '../subscriptions/subscription-status';

/** Longest bot prompt the platform admin can save. */
export const MAX_AI_SYSTEM_PROMPT_LENGTH = 20_000;
export const MAX_TENANT_NAME_LENGTH = 120;

/** A row of the platform admin's company list. */
export interface TenantListItem {
  readonly id: string;
  readonly name: string;
  readonly isActive: boolean;
  /** Configured channels (active or not). */
  readonly channels: readonly ChannelType[];
  readonly userCount: number;
  /** Conversations with a message in the last 30 days. */
  readonly conversationsLast30Days: number;
  /** Null: no subscription, the company never expires. */
  readonly subscription: SubscriptionSummary | null;
}

/** Everything the platform admin edits about a company. Secrets only masked. */
export interface TenantAdminView {
  readonly id: string;
  readonly name: string;
  readonly isActive: boolean;
  readonly aiSystemPrompt: string;
  readonly handoffWebhookUrl: string | null;
  readonly handoffWebhookSecretMasked: string | null;
  readonly channels: readonly ChannelType[];
  readonly subscription: SubscriptionSummary | null;
}

/** What owners and agents see of their own company: no prompt, no webhook. */
export interface TenantMemberView {
  readonly id: string;
  readonly name: string;
  readonly isActive: boolean;
  readonly channels: readonly ChannelType[];
  /** Only for roles allowed `subscription.read` (owners); null for agents. */
  readonly subscription: SubscriptionSummary | null;
}

/** Fields the platform admin can change. An absent field is left as it is. */
export interface TenantPatch {
  readonly name?: string;
  readonly isActive?: boolean;
  readonly aiSystemPrompt?: string;
  /** null removes the hand-off webhook. */
  readonly handoffWebhookUrl?: string | null;
  /** Stored encrypted. */
  readonly handoffWebhookSecret?: string;
}

/** TenantListItem as stored: the subscription status is computed later, against the clock. */
export type TenantListRecord = Omit<TenantListItem, 'subscription'> & {
  readonly subscription: SubscriptionTerms | null;
};

/** TenantAdminView as stored: the subscription status is computed later, against the clock. */
export type TenantAdminRecord = Omit<TenantAdminView, 'subscription'> & {
  readonly subscription: SubscriptionTerms | null;
};
