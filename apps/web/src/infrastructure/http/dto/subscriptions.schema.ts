import { z } from 'zod';
import { isoDate, subscriptionSummarySchema } from './common.schema';

export const planSchema = z.object({
  id: z.string(),
  name: z.string(),
  monthlyPrice: z.string(),
  currency: z.string(),
  description: z.string(),
  isActive: z.boolean(),
});

export const planListSchema = z.object({ plans: z.array(planSchema) });

/** The API names the computed summary `subscription`; the domain calls it `summary`. */
export const subscriptionDetailsSchema = z
  .object({
    planId: z.string(),
    planName: z.string(),
    startsAt: isoDate,
    expiresAt: isoDate,
    notes: z.string(),
    subscription: subscriptionSummarySchema.nullable(),
  })
  .transform(({ subscription, ...details }) => ({ ...details, summary: subscription }));

export const paymentSchema = z.object({
  id: z.string(),
  amount: z.string(),
  currency: z.string(),
  paidAt: isoDate,
  periodFrom: isoDate,
  periodTo: isoDate,
  note: z.string(),
  createdAt: isoDate,
});

export const subscriptionOverviewSchema = z.object({
  subscription: subscriptionDetailsSchema.nullable(),
  payments: z.array(paymentSchema),
});
