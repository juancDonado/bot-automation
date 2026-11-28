import { z } from 'zod';
import { channelSchema } from './common.schema';
import { lossReasonSchema, stageSchema } from './pipeline.schema';

const dealsSchema = z.object({ count: z.number(), value: z.string() });
const NO_DEALS = { count: 0, value: '0.00' };

/** An older API without the pipeline: an empty one. */
const pipelineMetricsSchema = z
  .object({
    won: dealsSchema,
    lost: dealsSchema,
    previousWon: dealsSchema,
    previousLost: dealsSchema,
    conversionRate: z.number().nullable(),
    previousConversionRate: z.number().nullable(),
    open: dealsSchema,
    openStages: z.array(dealsSchema.extend({ stage: stageSchema })),
    lossReasons: z.array(z.object({ reason: lossReasonSchema, count: z.number() })),
  })
  .default({
    won: NO_DEALS,
    lost: NO_DEALS,
    previousWon: NO_DEALS,
    previousLost: NO_DEALS,
    conversionRate: null,
    previousConversionRate: null,
    open: NO_DEALS,
    openStages: [],
    lossReasons: [],
  });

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
  pipeline: pipelineMetricsSchema,
});
