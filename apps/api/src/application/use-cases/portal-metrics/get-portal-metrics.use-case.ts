import { Inject, Injectable } from '@nestjs/common';
import type { MetricsPeriod, PortalMetrics, PortalMetricsQueryPort } from '../../../domain';
import { PORTAL_METRICS_QUERY_PORT } from '../../ports/injection-tokens';

@Injectable()
export class GetPortalMetricsUseCase {
  constructor(@Inject(PORTAL_METRICS_QUERY_PORT) private readonly query: PortalMetricsQueryPort) {}

  async execute(tenantId: string, period: MetricsPeriod): Promise<PortalMetrics> {
    const length = period.to.getTime() - period.from.getTime();
    const previous: MetricsPeriod = {
      from: new Date(period.from.getTime() - length),
      to: period.from,
      tz: period.tz,
    };
    const [totals, previousTotals, messagesPerDay, outcomes, perChannel] = await Promise.all([
      this.query.totals(tenantId, period),
      this.query.totals(tenantId, previous),
      this.query.messagesPerDay(tenantId, period),
      this.query.outcomes(tenantId, period),
      this.query.perChannel(tenantId, period),
    ]);
    return { period, totals, previousTotals, messagesPerDay, outcomes, perChannel };
  }
}
