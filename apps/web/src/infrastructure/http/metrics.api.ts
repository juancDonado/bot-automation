import type { MetricsPort } from '@/application/ports/metrics.port';
import type { ApiClient } from './api-client';
import { metricsSchema } from './dto/metrics.schema';

export function createMetricsApi(client: ApiClient): MetricsPort {
  return {
    get: (tenantId, period) =>
      client.get(`/portal/tenants/${encodeURIComponent(tenantId)}/metrics`, metricsSchema, { ...period }),
  };
}
