import { z } from 'zod';
import { Channel } from '@/domain/channel';
import { SubscriptionStatus, type SubscriptionSummary } from '@/domain/subscription';

/** ISO 8601 string → Date. */
export const isoDate = z
  .string()
  .datetime({ offset: true })
  .transform((value) => new Date(value));

export const channelSchema = z.nativeEnum(Channel);

export const subscriptionSummarySchema: z.ZodType<SubscriptionSummary, z.ZodTypeDef, unknown> = z.object({
  planName: z.string(),
  expiresAt: isoDate,
  status: z.nativeEnum(SubscriptionStatus),
  suspendsAt: isoDate,
});
