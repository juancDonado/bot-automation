import type { TenantsPort } from '@/application/ports/tenants.port';
import type { ApiClient } from './api-client';
import { tenantListSchema, tenantViewSchema } from './dto/tenants.schema';

export function createTenantsApi(client: ApiClient): TenantsPort {
  const one = (tenantId: string) => `/portal/tenants/${encodeURIComponent(tenantId)}`;
  return {
    async list() {
      return (await client.get('/portal/tenants', tenantListSchema)).tenants;
    },
    get: (tenantId) => client.get(one(tenantId), tenantViewSchema),
    create: (name) => client.post('/portal/tenants', tenantViewSchema, { name }),
    update: (tenantId, patch) => client.patch(one(tenantId), tenantViewSchema, patch),
  };
}
