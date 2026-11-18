import { BadRequestException } from '@nestjs/common';
import type { ListPaymentsUseCase, RecordPaymentUseCase, SetSubscriptionUseCase } from '../../../application';
import { anAdmin } from '../../../testing/portal-fixtures';
import { SubscriptionsController } from './subscriptions.controller';

describe('SubscriptionsController', () => {
  let set: { execute: jest.Mock };
  let record: { execute: jest.Mock };
  let list: { execute: jest.Mock };
  let controller: SubscriptionsController;

  beforeEach(() => {
    set = { execute: jest.fn().mockResolvedValue({}) };
    const paidAt = new Date('2026-11-14T00:00:00Z');
    record = {
      execute: jest.fn().mockResolvedValue({
        payment: { paidAt, periodFrom: paidAt, periodTo: paidAt, createdAt: paidAt },
      }),
    };
    list = { execute: jest.fn() };
    controller = new SubscriptionsController(
      set as unknown as SetSubscriptionUseCase,
      list as unknown as ListPaymentsUseCase,
      record as unknown as RecordPaymentUseCase,
    );
  });

  it('parses the subscription dates', async () => {
    await controller.set('tenant_1', {
      planId: 'plan_pro',
      startsAt: '2026-11-01T00:00:00Z',
      expiresAt: '2026-12-01T00:00:00Z',
    });

    expect(set.execute).toHaveBeenCalledWith('tenant_1', {
      planId: 'plan_pro',
      startsAt: new Date('2026-11-01T00:00:00Z'),
      expiresAt: new Date('2026-12-01T00:00:00Z'),
      notes: '',
    });
  });

  it('rejects a date that is not ISO 8601 with 400', async () => {
    await expect(
      controller.set('tenant_1', { planId: 'plan_pro', startsAt: 'mañana', expiresAt: '2026-12-01T00:00:00Z' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('records the payment as the current admin, amount as a decimal string', async () => {
    await controller.recordPayment(anAdmin(), 'tenant_1', {
      amount: 49.9,
      currency: 'USD',
      paidAt: '2026-11-14T00:00:00Z',
      periodFrom: '2026-11-01T00:00:00Z',
      periodTo: '2026-12-01T00:00:00Z',
    });

    expect(record.execute).toHaveBeenCalledWith(expect.objectContaining({ id: 'admin_1' }), 'tenant_1', {
      amount: '49.90',
      currency: 'USD',
      paidAt: new Date('2026-11-14T00:00:00Z'),
      periodFrom: new Date('2026-11-01T00:00:00Z'),
      periodTo: new Date('2026-12-01T00:00:00Z'),
      note: '',
    });
  });

  it('serializes payments with ISO dates', async () => {
    list.execute.mockResolvedValue({
      subscription: null,
      payments: [
        {
          id: 'pay_1',
          tenantId: 'tenant_1',
          amount: '49.90',
          currency: 'USD',
          paidAt: new Date('2026-11-14T00:00:00Z'),
          periodFrom: new Date('2026-11-01T00:00:00Z'),
          periodTo: new Date('2026-12-01T00:00:00Z'),
          note: '',
          recordedByUserId: 'admin_1',
          createdAt: new Date('2026-11-14T01:00:00Z'),
        },
      ],
    });

    const body = await controller.listPayments('tenant_1');

    expect(body.payments[0]).toMatchObject({ amount: '49.90', paidAt: '2026-11-14T00:00:00.000Z' });
  });
});
