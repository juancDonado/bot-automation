import type { MetricsPeriod, MetricsTotals, PortalMetricsQueryPort } from '../../../domain';
import { GetPortalMetricsUseCase } from './get-portal-metrics.use-case';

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
    };
  });

  it('computes the previous totals over the same-length period right before', async () => {
    const metrics = await new GetPortalMetricsUseCase(query).execute('tenant_1', period);

    expect(query.totals).toHaveBeenCalledWith('tenant_1', {
      from: new Date('2026-10-25T06:00:00Z'),
      to: new Date('2026-11-01T06:00:00Z'),
      tz: 'America/Mexico_City',
    });
    expect(metrics.totals).toBe(TOTALS);
    expect(metrics.previousTotals).toBe(PREVIOUS);
  });

  it('passes the period unchanged to every query', async () => {
    const metrics = await new GetPortalMetricsUseCase(query).execute('tenant_1', period);

    expect(query.messagesPerDay).toHaveBeenCalledWith('tenant_1', period);
    expect(query.outcomes).toHaveBeenCalledWith('tenant_1', period);
    expect(query.perChannel).toHaveBeenCalledWith('tenant_1', period);
    expect(metrics.period).toBe(period);
  });
});
