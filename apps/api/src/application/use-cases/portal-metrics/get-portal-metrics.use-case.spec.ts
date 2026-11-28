import type { MetricsPeriod, MetricsTotals, PipelineMetricsData, PortalMetricsQueryPort } from '../../../domain';
import { DEFAULT_PIPELINE, pipelineRepositoryMock } from '../../../testing/pipeline-fixtures';
import { GetPortalMetricsUseCase, pipelineMetrics } from './get-portal-metrics.use-case';

const NO_SALES: PipelineMetricsData = { current: [], enteredInPeriod: [], lossReasons: [] };

const TOTALS: MetricsTotals = { conversations: 3, inboundMessages: 10, leads: 1, handoffs: 1 };
const PREVIOUS: MetricsTotals = { conversations: 1, inboundMessages: 4, leads: 0, handoffs: 0 };

describe('GetPortalMetricsUseCase', () => {
  const period: MetricsPeriod = {
    from: new Date('2026-11-01T06:00:00Z'),
    to: new Date('2026-11-08T06:00:00Z'),
    tz: 'America/Mexico_City',
  };
  let query: jest.Mocked<PortalMetricsQueryPort>;

  beforeEach(() => {
    query = {
      totals: jest.fn((_tenantId: string, p: MetricsPeriod) =>
        Promise.resolve(p.from.getTime() === period.from.getTime() ? TOTALS : PREVIOUS),
      ),
      messagesPerDay: jest.fn().mockResolvedValue([]),
      outcomes: jest.fn().mockResolvedValue({ handedOff: 1, lead: 1, resolvedByBot: 1, other: 0 }),
      perChannel: jest.fn().mockResolvedValue([]),
      pipeline: jest.fn().mockResolvedValue(NO_SALES),
    };
  });

  it('computes the previous totals over the same-length period right before', async () => {
    const metrics = await new GetPortalMetricsUseCase(query, pipelineRepositoryMock()).execute('tenant_1', period);

    expect(query.totals).toHaveBeenCalledWith('tenant_1', {
      from: new Date('2026-10-25T06:00:00Z'),
      to: new Date('2026-11-01T06:00:00Z'),
      tz: 'America/Mexico_City',
    });
    expect(metrics.totals).toBe(TOTALS);
    expect(metrics.previousTotals).toBe(PREVIOUS);
  });

  it('passes the period unchanged to every query', async () => {
    const metrics = await new GetPortalMetricsUseCase(query, pipelineRepositoryMock()).execute('tenant_1', period);

    expect(query.messagesPerDay).toHaveBeenCalledWith('tenant_1', period);
    expect(query.outcomes).toHaveBeenCalledWith('tenant_1', period);
    expect(query.perChannel).toHaveBeenCalledWith('tenant_1', period);
    expect(metrics.period).toBe(period);
  });
});

describe('pipelineMetrics', () => {
  const count = (stageId: string, n: number, value: string) => ({ stageId, count: n, value });

  it('counts won and lost deals of the period, the conversion rate and the open pipeline now', () => {
    const metrics = pipelineMetrics(
      DEFAULT_PIPELINE,
      {
        current: [count('st_new', 4, '1000.00'), count('st_proposal', 2, '250.50'), count('st_won', 9, '9000.00')],
        enteredInPeriod: [count('st_won', 3, '3000.25'), count('st_lost', 1, '0.00'), count('st_new', 2, '10.00')],
        lossReasons: [
          { reason: 'NOT_NOW', count: 1 },
          { reason: 'PRICE', count: 3 },
        ],
      },
      { current: [], enteredInPeriod: [count('st_won', 1, '100.00'), count('st_lost', 3, '0.00')], lossReasons: [] },
    );

    expect(metrics.won).toEqual({ count: 3, value: '3000.25' });
    expect(metrics.lost).toEqual({ count: 1, value: '0.00' });
    expect(metrics.conversionRate).toBe(75);
    expect(metrics.previousConversionRate).toBe(25);
    expect(metrics.open).toEqual({ count: 6, value: '1250.50' });
    expect(metrics.openStages.map(({ stage, count: n }) => [stage.id, n])).toEqual([
      ['st_new', 4],
      ['st_contacted', 0],
      ['st_proposal', 2],
    ]);
    expect(metrics.lossReasons.map((loss) => loss.reason)).toEqual(['PRICE', 'NOT_NOW']);
  });

  it('has no conversion rate without closed deals', () => {
    expect(pipelineMetrics(DEFAULT_PIPELINE, NO_SALES, NO_SALES).conversionRate).toBeNull();
  });
});
