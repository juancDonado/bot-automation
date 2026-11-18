import { z } from 'zod';
import type { TenantView } from '@/domain/tenant';
import { channelSchema, subscriptionSummarySchema } from './common.schema';

export const tenantListItemSchema = z.object({
  id: z.string(),
  name: z.string(),
  isActive: z.boolean(),
  channels: z.array(channelSchema),
  userCount: z.number(),
  conversationsLast30Days: z.number(),
  subscription: subscriptionSummarySchema.nullable(),
});

export const tenantListSchema = z.object({ tenants: z.array(tenantListItemSchema) });

/** The admin view carries the bot settings; owners and agents get the member view without them. */
export const tenantViewSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    isActive: z.boolean(),
    channels: z.array(channelSchema),
    subscription: subscriptionSummarySchema.nullable(),
    aiSystemPrompt: z.string().optional(),
    handoffWebhookUrl: z.string().nullable().optional(),
    handoffWebhookSecretMasked: z.string().nullable().optional(),
  })
  .transform((view): TenantView => ({
    id: view.id,
    name: view.name,
    isActive: view.isActive,
    channels: view.channels,
    subscription: view.subscription,
    bot:
      view.aiSystemPrompt === undefined
        ? null
        : {
            aiSystemPrompt: view.aiSystemPrompt,
            handoffWebhookUrl: view.handoffWebhookUrl ?? null,
            handoffWebhookSecretMasked: view.handoffWebhookSecretMasked ?? null,
          },
  }));
