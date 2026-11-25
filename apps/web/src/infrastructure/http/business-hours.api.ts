import { z } from 'zod';
import type { BusinessHoursPort } from '@/application/ports/business-hours.port';
import type { ApiClient } from './api-client';

const dayHours = z.object({ from: z.string(), to: z.string() }).nullable();
const weeklySchema = z.object({
  mon: dayHours,
  tue: dayHours,
  wed: dayHours,
  thu: dayHours,
  fri: dayHours,
  sat: dayHours,
  sun: dayHours,
});
const responseSchema = z
  .object({
    businessHours: z.object({
      timeZone: z.string(),
      weekly: weeklySchema.nullable(),
      outOfHoursMessage: z.string().nullable(),
      defaultOutOfHoursMessage: z.string(),
    }),
  })
  .transform(({ businessHours }) => businessHours);

export function createBusinessHoursApi(client: ApiClient): BusinessHoursPort {
  const path = (tenantId: string) => `/portal/tenants/${encodeURIComponent(tenantId)}/business-hours`;
  return {
    get: (tenantId) => client.get(path(tenantId), responseSchema),
    save: (tenantId, settings) => client.put(path(tenantId), responseSchema, settings),
  };
}
