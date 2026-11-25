import { z } from 'zod';
import type { AutoAssignmentPort } from '@/application/ports/auto-assignment.port';
import type { ApiClient } from './api-client';

const responseSchema = z
  .object({ autoAssignment: z.object({ enabled: z.boolean(), availableNow: z.array(z.string()) }) })
  .transform(({ autoAssignment }) => autoAssignment);

export function createAutoAssignmentApi(client: ApiClient): AutoAssignmentPort {
  const path = (tenantId: string) => `/portal/tenants/${encodeURIComponent(tenantId)}/auto-assignment`;
  return {
    get: (tenantId) => client.get(path(tenantId), responseSchema),
    setEnabled: (tenantId, enabled) => client.put(path(tenantId), responseSchema, { enabled }),
  };
}
