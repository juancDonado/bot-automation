import type {
  Payment,
  Plan,
  PlanRepositoryPort,
  SubscriptionRepositoryPort,
  TenantSubscription,
} from '../../../domain';
import { DomainError } from '../../../domain';
import { anAdmin, mockTenantRepository } from '../../../testing/portal-fixtures';
import { TenantNotFoundError } from '../../errors/application.error';
import { PlanNotFoundError, SubscriptionNotFoundError } from '../../errors/portal.errors';
import { ManagePlansUseCase } from './manage-plans.use-case';
import { RecordPaymentUseCase } from './record-payment.use-case';
import { SetSubscriptionUseCase } from './set-subscription.use-case';
import { SubscriptionSummarizer } from './subscription-summarizer';

const NOW = new Date('2026-11-14T12:00:00Z');
const summarizer = new SubscriptionSummarizer(10, () => NOW);
const PLAN: Plan = {
  id: 'plan_pro',
  name: 'Pro',
  monthlyPrice: '49.90',
  currency: 'USD',
  description: '',
  isActive: true,
};
const { id: _planId, ...PLAN_INPUT } = PLAN;
const SUBSCRIPTION: TenantSubscription = {
  tenantId: 'tenant_1',
  planId: 'plan_pro',
  planName: 'Pro',
  startsAt: new Date('2026-10-01T00:00:00Z'),
  expiresAt: new Date('2026-11-01T00:00:00Z'),
  notes: '',
};

function mockSubscriptions(current: TenantSubscription | null = SUBSCRIPTION): jest.Mocked<SubscriptionRepositoryPort> {
  return {
    find: jest.fn().mockResolvedValue(current),
    upsert: jest.fn((tenantId: string, input) => Promise.resolve({ ...input, tenantId, planName: 'Pro' })),
    listPayments: jest.fn().mockResolvedValue([]),
    recordPayment: jest.fn((tenantId: string, payment, recordedByUserId: string, _expiresAt: Date) =>
      Promise.resolve({ ...payment, id: 'pay_1', tenantId, recordedByUserId, createdAt: NOW } as Payment),
    ),
    findActiveTenantsExpiredBefore: jest.fn().mockResolvedValue([]),
  };
}

function mockPlans(plan: Plan | null = PLAN): jest.Mocked<PlanRepositoryPort> {
  return {
    list: jest.fn().mockResolvedValue([PLAN]),
    find: jest.fn().mockResolvedValue(plan),
    create: jest.fn((input) => Promise.resolve({ ...input, id: 'plan_new' })),
    update: jest.fn().mockResolvedValue(PLAN),
  };
}

const PAYMENT = {
  amount: '49.90',
  currency: 'USD',
  paidAt: new Date('2026-11-14T00:00:00Z'),
  periodFrom: new Date('2026-11-01T00:00:00Z'),
  periodTo: new Date('2026-12-01T00:00:00Z'),
  note: 'Transferencia',
};

describe('RecordPaymentUseCase', () => {
  it('records the payment by the admin and returns the subscription moved to periodTo', async () => {
    const subscriptions = mockSubscriptions();
    subscriptions.find
      .mockResolvedValueOnce(SUBSCRIPTION)
      .mockResolvedValueOnce({ ...SUBSCRIPTION, expiresAt: PAYMENT.periodTo });

    const result = await new RecordPaymentUseCase(subscriptions, summarizer).execute(anAdmin(), 'tenant_1', PAYMENT);

    expect(subscriptions.recordPayment).toHaveBeenCalledWith('tenant_1', PAYMENT, 'admin_1', PAYMENT.periodTo);
    expect(result.subscription?.expiresAt).toBe('2026-12-01T00:00:00.000Z');
  });

  it('only touches the subscription repository: it never reactivates the company', async () => {
    const subscriptions = mockSubscriptions();
    const tenants = mockTenantRepository();

    await new RecordPaymentUseCase(subscriptions, summarizer).execute(anAdmin(), 'tenant_1', PAYMENT);

    // Reactivating a deactivated company stays a manual admin decision.
    expect(tenants.findById).not.toHaveBeenCalled();
    expect(subscriptions.upsert).not.toHaveBeenCalled();
  });

  it('a payment for an older period never moves the expiry back', async () => {
    const subscriptions = mockSubscriptions({ ...SUBSCRIPTION, expiresAt: new Date('2027-01-01T00:00:00Z') });

    await new RecordPaymentUseCase(subscriptions, summarizer).execute(anAdmin(), 'tenant_1', PAYMENT);

    expect(subscriptions.recordPayment).toHaveBeenCalledWith(
      'tenant_1',
      PAYMENT,
      'admin_1',
      new Date('2027-01-01T00:00:00Z'),
    );
  });

  it('rejects a period that ends before it starts', async () => {
    await expect(
      new RecordPaymentUseCase(mockSubscriptions(), summarizer).execute(anAdmin(), 'tenant_1', {
        ...PAYMENT,
        periodTo: PAYMENT.periodFrom,
      }),
    ).rejects.toThrow(DomainError);
  });

  it('rejects an amount that is not money', async () => {
    await expect(
      new RecordPaymentUseCase(mockSubscriptions(), summarizer).execute(anAdmin(), 'tenant_1', {
        ...PAYMENT,
        amount: '49.999',
      }),
    ).rejects.toThrow(DomainError);
  });

  it('needs a subscription', async () => {
    await expect(
      new RecordPaymentUseCase(mockSubscriptions(null), summarizer).execute(anAdmin(), 'tenant_1', PAYMENT),
    ).rejects.toThrow(SubscriptionNotFoundError);
  });
});

describe('SetSubscriptionUseCase', () => {
  const INPUT = {
    planId: 'plan_pro',
    startsAt: new Date('2026-11-01T00:00:00Z'),
    expiresAt: new Date('2026-12-01T00:00:00Z'),
    notes: '',
  };

  it('sets the plan and dates and returns the summary', async () => {
    const result = await new SetSubscriptionUseCase(
      mockSubscriptions(null),
      mockPlans(),
      mockTenantRepository(),
      summarizer,
    ).execute('tenant_1', INPUT);

    expect(result.subscription).toMatchObject({ planName: 'Pro', expiresAt: '2026-12-01T00:00:00.000Z' });
  });

  it('rejects an unknown plan', async () => {
    await expect(
      new SetSubscriptionUseCase(mockSubscriptions(), mockPlans(null), mockTenantRepository(), summarizer).execute(
        'tenant_1',
        INPUT,
      ),
    ).rejects.toThrow(PlanNotFoundError);
  });

  it('rejects an unknown company', async () => {
    await expect(
      new SetSubscriptionUseCase(mockSubscriptions(), mockPlans(), mockTenantRepository(null), summarizer).execute(
        'nope',
        INPUT,
      ),
    ).rejects.toThrow(TenantNotFoundError);
  });

  it('rejects an expiry before the start', async () => {
    await expect(
      new SetSubscriptionUseCase(mockSubscriptions(), mockPlans(), mockTenantRepository(), summarizer).execute(
        'tenant_1',
        { ...INPUT, expiresAt: INPUT.startsAt },
      ),
    ).rejects.toThrow(DomainError);
  });
});

describe('ManagePlansUseCase', () => {
  it('creates a plan with a trimmed name', async () => {
    const plans = mockPlans();

    await new ManagePlansUseCase(plans).create({ ...PLAN_INPUT, name: '  Básico ' });

    expect(plans.create).toHaveBeenCalledWith({ ...PLAN_INPUT, name: 'Básico' });
  });

  it.each([
    ['an empty name', { name: ' ' }],
    ['a negative or malformed price', { monthlyPrice: '-1' }],
    ['a lowercase currency', { currency: 'usd' }],
  ])('rejects %s', async (_case, override) => {
    await expect(new ManagePlansUseCase(mockPlans()).create({ ...PLAN_INPUT, ...override })).rejects.toThrow(
      DomainError,
    );
  });
});
