import { canPerform, type PortalAction } from './portal-permissions';
import { UserRole } from './user-role.enum';

const { PLATFORM_ADMIN: ADMIN, TENANT_OWNER: OWNER, TENANT_AGENT: AGENT } = UserRole;

// Copy of the permission table in the design spec (section 3).
const TABLE: readonly [PortalAction, boolean, boolean, boolean][] = [
  ['tenant.read', true, true, true],
  ['tenant.manage', true, false, false],
  ['users.manage', true, false, false],
  ['bot.manage', true, false, false],
  ['plans.manage', true, false, false],
  ['subscription.manage', true, false, false],
  ['conversations.read', true, true, true],
  ['conversations.reply', true, true, true],
  ['metrics.read', true, true, true],
  ['channels.manage', true, true, false],
  ['subscription.read', true, true, false],
];

describe('canPerform', () => {
  it.each(TABLE)('%s → admin %s, owner %s, agent %s', (action, admin, owner, agent) => {
    expect(canPerform(ADMIN, action)).toBe(admin);
    expect(canPerform(OWNER, action)).toBe(owner);
    expect(canPerform(AGENT, action)).toBe(agent);
  });
});
