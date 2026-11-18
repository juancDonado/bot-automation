import type { PlansPort } from '@/application/ports/plans.port';
import type { SubscriptionsPort } from '@/application/ports/subscriptions.port';
import type { ApiClient } from './api-client';
import {
  planListSchema,
  planSchema,
  subscriptionDetailsSchema,
  subscriptionOverviewSchema,
} from './dto/subscriptions.schema';

export function createSubscriptionsApi(client: ApiClient): SubscriptionsPort {
  const base = (tenantId: string) => `/portal/tenants/${encodeURIComponent(tenantId)}/subscription`;
  return {
    overview: (tenantId) => client.get(`${base(tenantId)}/payments`, subscriptionOverviewSchema),
    set: (tenantId, input) =>
      client.put(base(tenantId), subscriptionDetailsSchema, {
        planId: input.planId,
        startsAt: input.startsAt.toISOString(),
        expiresAt: input.expiresAt.toISOString(),
        notes: input.notes,
      }),
    recordPayment: (tenantId, input) =>
      client.post(`${base(tenantId)}/payments`, subscriptionDetailsSchema, {
        amount: input.amount,
        currency: input.currency,
        paidAt: input.paidAt.toISOString(),
        periodFrom: input.periodFrom.toISOString(),
        periodTo: input.periodTo.toISOString(),
        note: input.note,
      }),
  };
}

export function createPlansApi(client: ApiClient): PlansPort {
  return {
    async list() {
      return (await client.get('/portal/plans', planListSchema)).plans;
    },
    create: (input) => client.post('/portal/plans', planSchema, input),
    update: (planId, patch) => client.patch(`/portal/plans/${encodeURIComponent(planId)}`, planSchema, patch),
  };
}
