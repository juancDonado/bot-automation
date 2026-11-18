import { Logger } from '@nestjs/common';
import type { SubscriptionRepositoryPort, TenantAdminRepositoryPort, TenantSubscription } from '../../../domain';
import { DeactivateExpiredTenantsUseCase } from './deactivate-expired-tenants.use-case';

const EXPIRED: TenantSubscription = {
  tenantId: 'tenant_late',
  planId: 'plan_pro',
  planName: 'Pro',
  startsAt: new Date('2026-11-30T00:00:00Z'),
  expiresAt: new Date('2026-12-30T00:00:00Z'),
  notes: '',
};

function mocks(expired: readonly TenantSubscription[]) {
  const subscriptions = {
    findActiveTenantsExpiredBefore: jest.fn().mockResolvedValue(expired),
  } as unknown as jest.Mocked<SubscriptionRepositoryPort>;
  const tenants = {
    update: jest.fn().mockResolvedValue(undefined),
  } as unknown as jest.Mocked<TenantAdminRepositoryPort>;
  return { subscriptions, tenants };
}

describe('DeactivateExpiredTenantsUseCase', () => {
  let log: jest.SpyInstance;

  beforeEach(() => {
    log = jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
  });

  afterEach(() => log.mockRestore());

  it('deactivates the active companies whose grace period is over, and says why', async () => {
    const { subscriptions, tenants } = mocks([EXPIRED]);

    const result = await new DeactivateExpiredTenantsUseCase(subscriptions, tenants, 10).execute(
      new Date('2027-01-10T06:00:00Z'),
    );

    expect(subscriptions.findActiveTenantsExpiredBefore).toHaveBeenCalledWith(new Date('2026-12-31T06:00:00Z'));
    expect(tenants.update).toHaveBeenCalledWith('tenant_late', { isActive: false });
    expect(result).toEqual({ deactivated: ['tenant_late'] });
    expect(log).toHaveBeenCalledWith(
      'Tenant tenant_late deactivated: subscription expired on 2026-12-30T00:00:00.000Z, grace of 10 days elapsed.',
    );
  });

  it('does nothing when no company is past its grace period (running twice is harmless)', async () => {
    const { subscriptions, tenants } = mocks([]);

    const result = await new DeactivateExpiredTenantsUseCase(subscriptions, tenants, 10).execute(new Date());

    expect(tenants.update).not.toHaveBeenCalled();
    expect(result).toEqual({ deactivated: [] });
  });
});
