import { Role, type SessionUser } from './user';

export type PortalAction =
  | 'tenant.read'
  | 'tenant.manage'
  | 'users.manage'
  | 'conversations.read'
  | 'conversations.reply'
  | 'metrics.read'
  | 'channels.manage'
  | 'hours.manage'
  | 'tags.manage'
  | 'pipeline.manage'
  | 'bot.manage'
  | 'plans.manage'
  | 'subscription.manage'
  | 'subscription.read';

const { PLATFORM_ADMIN, TENANT_OWNER, TENANT_AGENT } = Role;

/**
 * Mirror of the backend's `portal-permissions.ts`. The UI uses it only to hide
 * what a role cannot do; the backend is what actually enforces it.
 */
const ALLOWED_ROLES: Readonly<Record<PortalAction, readonly Role[]>> = {
  'tenant.read': [PLATFORM_ADMIN, TENANT_OWNER, TENANT_AGENT],
  'tenant.manage': [PLATFORM_ADMIN],
  'users.manage': [PLATFORM_ADMIN],
  'conversations.read': [PLATFORM_ADMIN, TENANT_OWNER, TENANT_AGENT],
  'conversations.reply': [PLATFORM_ADMIN, TENANT_OWNER, TENANT_AGENT],
  'metrics.read': [PLATFORM_ADMIN, TENANT_OWNER, TENANT_AGENT],
  'channels.manage': [PLATFORM_ADMIN, TENANT_OWNER],
  'hours.manage': [PLATFORM_ADMIN, TENANT_OWNER],
  'tags.manage': [PLATFORM_ADMIN, TENANT_OWNER],
  'pipeline.manage': [PLATFORM_ADMIN, TENANT_OWNER],
  'bot.manage': [PLATFORM_ADMIN],
  'plans.manage': [PLATFORM_ADMIN],
  'subscription.manage': [PLATFORM_ADMIN],
  'subscription.read': [PLATFORM_ADMIN, TENANT_OWNER],
};

export function can(user: SessionUser, action: PortalAction): boolean {
  return ALLOWED_ROLES[action].includes(user.role);
}

/** Where a user lands after signing in. */
export function homePath(user: SessionUser): string {
  return user.tenantId === null ? '/companies' : `/t/${user.tenantId}/dashboard`;
}
