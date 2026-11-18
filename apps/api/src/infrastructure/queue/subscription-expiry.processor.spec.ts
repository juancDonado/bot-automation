import type { Job } from 'bullmq';
import type { DeactivateExpiredTenantsUseCase } from '../../application';
import { SubscriptionExpiryProcessor } from './subscription-expiry.processor';

describe('SubscriptionExpiryProcessor', () => {
  it('runs the expiry check with the current time', async () => {
    const execute = jest.fn().mockResolvedValue({ deactivated: [] });
    const processor = new SubscriptionExpiryProcessor({ execute } as unknown as DeactivateExpiredTenantsUseCase);
    const before = Date.now();

    await processor.process({ name: 'deactivate-expired' } as Job);

    const [now] = execute.mock.calls[0] as [Date];
    expect(now.getTime()).toBeGreaterThanOrEqual(before);
    expect(now.getTime()).toBeLessThanOrEqual(Date.now());
  });
});
