import { todayIn } from './dates';
import { defaultPaymentPeriod, subscriptionBanner, SubscriptionStatus, type SubscriptionSummary } from './subscription';
import { Role, type SessionUser } from './user';

const user = (role: Role): SessionUser => ({
  id: 'u1',
  email: 'ana@casanebula.com',
  name: 'Ana',
  role,
  tenantId: role === Role.PLATFORM_ADMIN ? null : 'tenant_1',
  mustChangePassword: false,
  locale: null,
  isAvailable: false,
});

const summary = (status: SubscriptionStatus): SubscriptionSummary => ({
  planName: 'Pro',
  expiresAt: new Date('2026-12-31T00:00:00Z'),
  status,
  suspendsAt: new Date('2027-01-10T00:00:00Z'),
});

describe('subscriptionBanner', () => {
  it('warns the owner when the subscription is about to expire', () => {
    expect(subscriptionBanner(user(Role.TENANT_OWNER), summary(SubscriptionStatus.EXPIRING))).toEqual({
      tone: 'warning',
      kind: 'expiring',
      date: new Date('2026-12-31T00:00:00Z'),
    });
  });

  it.each([SubscriptionStatus.GRACE, SubscriptionStatus.EXPIRED])(
    'tells the owner when the service will be suspended (%s)',
    (status) => {
      expect(subscriptionBanner(user(Role.TENANT_OWNER), summary(status))).toEqual({
        tone: 'danger',
        kind: 'suspending',
        date: new Date('2027-01-10T00:00:00Z'),
      });
    },
  );

  it('shows nothing while the subscription is up to date or there is none', () => {
    expect(subscriptionBanner(user(Role.TENANT_OWNER), summary(SubscriptionStatus.ACTIVE))).toBeNull();
    expect(subscriptionBanner(user(Role.TENANT_OWNER), null)).toBeNull();
  });

  it('never shows to agents nor to the platform admin', () => {
    expect(subscriptionBanner(user(Role.TENANT_AGENT), summary(SubscriptionStatus.GRACE))).toBeNull();
    expect(subscriptionBanner(user(Role.PLATFORM_ADMIN), summary(SubscriptionStatus.GRACE))).toBeNull();
  });
});

describe('todayIn', () => {
  it('is the calendar day of the person, as a UTC day', () => {
    // 21:30 on the 14th in Buenos Aires is already the 15th in UTC.
    expect(todayIn(new Date('2026-11-15T00:30:00Z'), 'America/Argentina/Buenos_Aires')).toEqual(
      new Date('2026-11-14T00:00:00Z'),
    );
    expect(todayIn(new Date('2026-11-15T00:30:00Z'), 'UTC')).toEqual(new Date('2026-11-15T00:00:00Z'));
  });
});

describe('defaultPaymentPeriod', () => {
  it('in the evening in the Americas, an expired subscription starts on the local today', () => {
    const today = todayIn(new Date('2026-11-15T00:30:00Z'), 'America/Argentina/Buenos_Aires');

    expect(defaultPaymentPeriod(new Date('2026-11-03T00:00:00Z'), today).periodFrom).toEqual(
      new Date('2026-11-14T00:00:00Z'),
    );
  });

  it('starts at the current expiry when it is still in the future', () => {
    expect(defaultPaymentPeriod(new Date('2026-12-31T00:00:00Z'), new Date('2026-12-20T10:00:00Z'))).toEqual({
      periodFrom: new Date('2026-12-31T00:00:00Z'),
      periodTo: new Date('2027-01-31T00:00:00Z'),
    });
  });

  it('starts today when the subscription already expired', () => {
    expect(defaultPaymentPeriod(new Date('2026-11-03T00:00:00Z'), new Date('2026-11-14T00:00:00Z'))).toEqual({
      periodFrom: new Date('2026-11-14T00:00:00Z'),
      periodTo: new Date('2026-12-14T00:00:00Z'),
    });
  });

  it('ends on the last day of a shorter next month', () => {
    expect(defaultPaymentPeriod(new Date('2027-01-31T00:00:00Z'), new Date('2027-01-10T00:00:00Z')).periodTo).toEqual(
      new Date('2027-02-28T00:00:00Z'),
    );
  });
});
