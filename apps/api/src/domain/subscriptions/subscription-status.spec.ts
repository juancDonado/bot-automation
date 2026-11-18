import { SubscriptionStatus, subscriptionStatusAt, summarizeSubscription } from './subscription-status';

describe('subscriptionStatusAt', () => {
  const expiresAt = new Date('2026-12-31T00:00:00Z');

  it.each([
    ['2026-12-23T23:59:59Z', SubscriptionStatus.ACTIVE],
    ['2026-12-24T00:00:00Z', SubscriptionStatus.EXPIRING],
    ['2026-12-30T23:59:59Z', SubscriptionStatus.EXPIRING],
    ['2026-12-31T00:00:00Z', SubscriptionStatus.GRACE],
    ['2027-01-09T23:59:00Z', SubscriptionStatus.GRACE],
    ['2027-01-10T00:00:00Z', SubscriptionStatus.EXPIRED],
  ])('at %s the subscription is %s (10 grace days)', (now, status) => {
    expect(subscriptionStatusAt(expiresAt, new Date(now), 10)).toBe(status);
  });
});

describe('summarizeSubscription', () => {
  it('gives the plan, status and the day the service is suspended', () => {
    const summary = summarizeSubscription(
      { planName: 'Pro', expiresAt: new Date('2026-12-31T00:00:00Z') },
      new Date('2026-12-31T12:00:00Z'),
      10,
    );

    expect(summary).toEqual({
      planName: 'Pro',
      expiresAt: '2026-12-31T00:00:00.000Z',
      status: SubscriptionStatus.GRACE,
      suspendsAt: '2027-01-10T00:00:00.000Z',
    });
  });

  it('a company without subscription has no summary (it never expires)', () => {
    expect(summarizeSubscription(null, new Date(), 10)).toBeNull();
  });
});
