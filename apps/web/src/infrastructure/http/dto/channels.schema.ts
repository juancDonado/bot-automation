import { z } from 'zod';
import { channelSchema } from './common.schema';

export const channelViewSchema = z.object({
  channel: channelSchema,
  isConfigured: z.boolean(),
  isActive: z.boolean(),
  publicFields: z.record(z.string()),
  maskedSecrets: z.record(z.string()),
  webhook: z.object({ callbackUrl: z.string(), verifyToken: z.string() }).nullable(),
});

export const channelListSchema = z.object({ channels: z.array(channelViewSchema) });

export const connectionResultSchema = z.union([
  z.object({ ok: z.literal(true) }),
  z.object({ ok: z.literal(false), reason: z.string() }),
]);
