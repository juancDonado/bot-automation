import { Get, Param, Query } from '@nestjs/common';
import { z } from 'zod';
import { GetPortalMetricsUseCase } from '../../../application';
import type { ChannelMetrics, DailyMessages, MetricsOutcomes, MetricsTotals, PipelineMetrics } from '../../../domain';
import { calendarDays, parseMetricsPeriod } from './metrics-period.util';
import { parseInput } from './parse-input.util';
import { PortalAccess, PortalController } from './portal-access.decorator';

const metricsQuerySchema = z.object({
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  tz: z.string().min(1).max(64),
});

interface MetricsView {
  readonly period: { readonly from: string; readonly to: string; readonly tz: string };
  readonly totals: MetricsTotals;
  readonly previousTotals: MetricsTotals;
  readonly messagesPerDay: readonly DailyMessages[];
  readonly outcomes: MetricsOutcomes;
  readonly perChannel: readonly ChannelMetrics[];
  readonly pipeline: PipelineMetrics;
}

/** Dashboard numbers of one tenant. `from`/`to` are inclusive local days in `tz`. */
@PortalController('portal/tenants/:tenantId/metrics')
export class MetricsController {
  constructor(private readonly getMetrics: GetPortalMetricsUseCase) {}

  @Get()
  @PortalAccess('metrics.read')
  async metrics(@Param('tenantId') tenantId: string, @Query() query: unknown): Promise<MetricsView> {
    const input = parseInput(metricsQuerySchema, query);
    const metrics = await this.getMetrics.execute(tenantId, parseMetricsPeriod(input));

    const byDay = new Map(metrics.messagesPerDay.map((day) => [day.day, day]));
    return {
      period: { from: input.from, to: input.to, tz: input.tz },
      totals: metrics.totals,
      previousTotals: metrics.previousTotals,
      messagesPerDay: calendarDays(input.from, input.to).map(
        (day) => byDay.get(day) ?? { day, inbound: 0, botReplies: 0 },
      ),
      outcomes: metrics.outcomes,
      perChannel: metrics.perChannel,
      pipeline: metrics.pipeline,
    };
  }
}
