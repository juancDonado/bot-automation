import type { Tenant as PrismaTenant, TenantChannelConfig as PrismaTenantChannelConfig } from '@prisma/client';
import {
  maskSecret,
  type SubscriptionTerms,
  Tenant,
  type TenantAdminRecord,
  type TenantChannelContext,
} from '../../../domain';
import { decryptCredentials, type SecretCipher } from '../../shared/secret-cipher';
import { toWeeklyHours } from './business-hours.mapper';
import { toDomainChannelType } from './enum.mapper';

export function toDomainTenant(row: PrismaTenant): Tenant {
  return Tenant.create({
    id: row.id,
    name: row.name,
    isActive: row.isActive,
    createdAt: row.createdAt,
  });
}

/** A channel config row loaded with `include: { tenant: { select: CHANNEL_CONTEXT_TENANT_FIELDS } }`. */
export type PrismaChannelConfigWithPrompt = PrismaTenantChannelConfig & {
  tenant: Pick<PrismaTenant, 'aiSystemPrompt' | 'timeZone' | 'businessHours' | 'outOfHoursMessage'>;
};

/** What the bot needs of its company on every message: the prompt and the hours of the team. */
export const CHANNEL_CONTEXT_TENANT_FIELDS = {
  aiSystemPrompt: true,
  timeZone: true,
  businessHours: true,
  outOfHoursMessage: true,
} as const;

export function toDomainTenantChannelContext(
  row: PrismaChannelConfigWithPrompt,
  cipher: SecretCipher,
): TenantChannelContext {
  return {
    tenantId: row.tenantId,
    channel: toDomainChannelType(row.channel),
    credentials: decryptCredentials(row.credentials as Readonly<Record<string, string>>, cipher),
    // The prompt belongs to the tenant: same bot whatever channel the customer uses.
    aiSystemPrompt: row.tenant.aiSystemPrompt,
    isActive: row.isActive,
    businessHours: { timeZone: row.tenant.timeZone, weekly: toWeeklyHours(row.tenant.businessHours) },
    outOfHoursMessage: row.tenant.outOfHoursMessage,
  };
}

/** A tenant row loaded with its channels and its subscription (with the plan name). */
export type PrismaTenantWithChannels = PrismaTenant & {
  channelConfigs: readonly Pick<PrismaTenantChannelConfig, 'channel'>[];
  subscription: { expiresAt: Date; plan: { name: string } } | null;
};

/** Admin view of a company: the hand-off webhook secret leaves this layer only masked. */
export function toTenantAdminView(row: PrismaTenantWithChannels, cipher: SecretCipher): TenantAdminRecord {
  return {
    id: row.id,
    name: row.name,
    isActive: row.isActive,
    aiSystemPrompt: row.aiSystemPrompt,
    handoffWebhookUrl: row.handoffWebhookUrl,
    handoffWebhookSecretMasked: row.handoffWebhookSecret ? maskSecret(cipher.decrypt(row.handoffWebhookSecret)) : null,
    channels: row.channelConfigs.map((config) => toDomainChannelType(config.channel)),
    subscription: toSubscriptionTerms(row.subscription),
  };
}

export function toSubscriptionTerms(
  subscription: { expiresAt: Date; plan: { name: string } } | null,
): SubscriptionTerms | null {
  return subscription ? { planName: subscription.plan.name, expiresAt: subscription.expiresAt } : null;
}
