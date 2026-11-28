import { UserRole } from './user-role.enum';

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

const { PLATFORM_ADMIN, TENANT_OWNER, TENANT_AGENT } = UserRole;

/** Single source of truth for portal permissions (design spec, section 3). */
const ALLOWED_ROLES: Readonly<Record<PortalAction, readonly UserRole[]>> = {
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

export function canPerform(role: UserRole, action: PortalAction): boolean {
  return ALLOWED_ROLES[action].includes(role);
}
