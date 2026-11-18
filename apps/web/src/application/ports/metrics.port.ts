import type { PortalMetrics } from '@/domain/metrics';
import type { MetricsPeriodInput } from '@/domain/period';

export interface MetricsPort {
  get(tenantId: string, period: MetricsPeriodInput): Promise<PortalMetrics>;
}
