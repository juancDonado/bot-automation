import { can, homePath, type PortalAction } from './permissions';
import { Role, type SessionUser } from './user';

const user = (role: Role, tenantId: string | null = 'tenant_1'): SessionUser => ({
  id: 'u1',
  email: 'ana@casanebula.com',
  name: 'Ana',
  role,
  tenantId: role === Role.PLATFORM_ADMIN ? null : tenantId,
  mustChangePassword: false,
  locale: null,
  isAvailable: false,
});

describe('can', () => {
  const table: [PortalAction, boolean, boolean, boolean][] = [
    // action, admin, owner, agent
    ['tenant.read', true, true, true],
    ['tenant.manage', true, false, false],
    ['users.manage', true, false, false],
    ['conversations.read', true, true, true],
    ['conversations.reply', true, true, true],
    ['metrics.read', true, true, true],
    ['channels.manage', true, true, false],
    ['bot.manage', true, false, false],
    ['plans.manage', true, false, false],
    ['subscription.manage', true, false, false],
    ['subscription.read', true, true, false],
  ];

  it.each(table)('%s: admin %s, owner %s, agent %s', (action, admin, owner, agent) => {
    expect(can(user(Role.PLATFORM_ADMIN), action)).toBe(admin);
    expect(can(user(Role.TENANT_OWNER), action)).toBe(owner);
    expect(can(user(Role.TENANT_AGENT), action)).toBe(agent);
  });
});

describe('homePath', () => {
  it('sends the platform admin to the company list', () => {
    expect(homePath(user(Role.PLATFORM_ADMIN))).toBe('/companies');
  });

  it('sends owners and agents to the dashboard of their company', () => {
    expect(homePath(user(Role.TENANT_OWNER, 'tenant_9'))).toBe('/t/tenant_9/dashboard');
    expect(homePath(user(Role.TENANT_AGENT, 'tenant_9'))).toBe('/t/tenant_9/dashboard');
  });
});
