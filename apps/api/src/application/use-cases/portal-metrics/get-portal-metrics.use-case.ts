import { Inject, Injectable } from '@nestjs/common';
import {
  type DealTotals,
  type MetricsPeriod,
  type PipelineMetrics,
  type PipelineMetricsData,
  type PipelineRepositoryPort,
  type PipelineStage,
  type PortalMetrics,
  type PortalMetricsQueryPort,
  sortStages,
  sumMoney,
} from '../../../domain';
import { PIPELINE_REPOSITORY_PORT, PORTAL_METRICS_QUERY_PORT } from '../../ports/injection-tokens';

/** What the stages of `kind` hold in `counts`. */
function totalsOf(
  stages: readonly PipelineStage[],
  kind: PipelineStage['kind'],
  counts: PipelineMetricsData['current'],
): DealTotals {
  const ids = new Set(stages.filter((stage) => stage.kind === kind).map((stage) => stage.id));
  const held = counts.filter((count) => ids.has(count.stageId));
  return {
    count: held.reduce((sum, count) => sum + count.count, 0),
    value: sumMoney(held.map((count) => count.value)),
  };
}

function conversionRate(won: DealTotals, lost: DealTotals): number | null {
  const closed = won.count + lost.count;
  return closed === 0 ? null : Math.round((won.count / closed) * 100);
}

/** Gives the raw counts their meaning: won and lost in the period, the open pipeline now. */
export function pipelineMetrics(
  stages: readonly PipelineStage[],
  data: PipelineMetricsData,
  previous: PipelineMetricsData,
): PipelineMetrics {
  const won = totalsOf(stages, 'WON', data.enteredInPeriod);
  const lost = totalsOf(stages, 'LOST', data.enteredInPeriod);
  const previousWon = totalsOf(stages, 'WON', previous.enteredInPeriod);
  const previousLost = totalsOf(stages, 'LOST', previous.enteredInPeriod);
  return {
    won,
    lost,
    previousWon,
    previousLost,
    conversionRate: conversionRate(won, lost),
    previousConversionRate: conversionRate(previousWon, previousLost),
    open: totalsOf(stages, 'OPEN', data.current),
    openStages: sortStages(stages)
      .filter((stage) => stage.kind === 'OPEN')
      .map((stage) => {
        const held = data.current.find((count) => count.stageId === stage.id);
        return { stage, count: held?.count ?? 0, value: held?.value ?? '0.00' };
      }),
    lossReasons: [...data.lossReasons].sort((a, b) => b.count - a.count),
  };
}

@Injectable()
export class GetPortalMetricsUseCase {
  constructor(
    @Inject(PORTAL_METRICS_QUERY_PORT) private readonly query: PortalMetricsQueryPort,
    @Inject(PIPELINE_REPOSITORY_PORT) private readonly pipeline: PipelineRepositoryPort,
  ) {}

  async execute(tenantId: string, period: MetricsPeriod): Promise<PortalMetrics> {
    const length = period.to.getTime() - period.from.getTime();
    const previous: MetricsPeriod = {
      from: new Date(period.from.getTime() - length),
      to: period.from,
      tz: period.tz,
    };
    const stages = await this.pipeline.stages(tenantId);
    const lostIds = stages.filter((stage) => stage.kind === 'LOST').map((stage) => stage.id);
    const [totals, previousTotals, messagesPerDay, outcomes, perChannel, sales, previousSales] = await Promise.all([
      this.query.totals(tenantId, period),
      this.query.totals(tenantId, previous),
      this.query.messagesPerDay(tenantId, period),
      this.query.outcomes(tenantId, period),
      this.query.perChannel(tenantId, period),
      this.query.pipeline(tenantId, period, lostIds),
      this.query.pipeline(tenantId, previous, lostIds),
    ]);
    return {
      period,
      totals,
      previousTotals,
      messagesPerDay,
      outcomes,
      perChannel,
      pipeline: pipelineMetrics(stages, sales, previousSales),
    };
  }
}
