import { z } from 'zod';
import { channelSchema } from './common.schema';

const totalsSchema = z.object({
  conversations: z.number(),
  inboundMessages: z.number(),
  leads: z.number(),
  handoffs: z.number(),
});

export const metricsSchema = z.object({
  totals: totalsSchema,
  previousTotals: totalsSchema,
  messagesPerDay: z.array(z.object({ day: z.string(), inbound: z.number(), botReplies: z.number() })),
  outcomes: z.object({ handedOff: z.number(), lead: z.number(), resolvedByBot: z.number(), other: z.number() }),
  perChannel: z.array(
    z.object({
      channel: channelSchema,
      conversations: z.number(),
      leads: z.number(),
      medianResponseSeconds: z.number().nullable(),
    }),
  ),
});
