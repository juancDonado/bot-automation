import type {
  ChannelMetrics,
  DailyMessages,
  MetricsOutcomes,
  MetricsPeriod,
  MetricsTotals,
} from '../portal/metrics.read-model';

/**
 * Aggregations behind the portal dashboard, always scoped by tenantId.
 * Definitions are the ones of the design spec (section 4.6), documented on
 * each read-model field. Days with no data are omitted by messagesPerDay.
 */
export interface PortalMetricsQueryPort {
  totals(tenantId: string, period: MetricsPeriod): Promise<MetricsTotals>;
  messagesPerDay(tenantId: string, period: MetricsPeriod): Promise<readonly DailyMessages[]>;
  outcomes(tenantId: string, period: MetricsPeriod): Promise<MetricsOutcomes>;
  perChannel(tenantId: string, period: MetricsPeriod): Promise<readonly ChannelMetrics[]>;
}
