import { BadRequestException } from '@nestjs/common';
import type { GetPortalMetricsUseCase } from '../../../application';
import type { PortalMetrics } from '../../../domain';
import { MetricsController } from './metrics.controller';

const ZERO = { conversations: 0, inboundMessages: 0, leads: 0, handoffs: 0 };

describe('MetricsController', () => {
  let execute: jest.Mock;
  let controller: MetricsController;

  beforeEach(() => {
    execute = jest.fn((_tenantId: string, period: PortalMetrics['period']) =>
      Promise.resolve<PortalMetrics>({
        period,
        totals: ZERO,
        previousTotals: ZERO,
        messagesPerDay: [{ day: '2026-11-02', inbound: 4, botReplies: 3 }],
        outcomes: { handedOff: 0, lead: 0, resolvedByBot: 0, other: 0 },
        perChannel: [],
        pipeline: {
          won: { count: 0, value: '0.00' },
          lost: { count: 0, value: '0.00' },
          previousWon: { count: 0, value: '0.00' },
          previousLost: { count: 0, value: '0.00' },
          conversionRate: null,
          previousConversionRate: null,
          open: { count: 0, value: '0.00' },
          openStages: [],
          lossReasons: [],
        },
      }),
    );
    controller = new MetricsController({ execute } as unknown as GetPortalMetricsUseCase);
  });

  it('fills every day of the period, with zeros where there was no traffic', async () => {
    const body = await controller.metrics('tenant_1', { from: '2026-11-01', to: '2026-11-03', tz: 'UTC' });

    expect(body.messagesPerDay).toEqual([
      { day: '2026-11-01', inbound: 0, botReplies: 0 },
      { day: '2026-11-02', inbound: 4, botReplies: 3 },
      { day: '2026-11-03', inbound: 0, botReplies: 0 },
    ]);
    expect(body.period).toEqual({
      from: '2026-11-01',
      to: '2026-11-03',
      tz: 'UTC',
    });
  });

  it('requires from, to and tz', async () => {
    await expect(controller.metrics('tenant_1', { from: '2026-11-01' })).rejects.toThrow(BadRequestException);
  });
});
