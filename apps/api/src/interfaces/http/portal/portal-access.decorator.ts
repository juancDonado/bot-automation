import { applyDecorators, Controller, SetMetadata, UseFilters } from '@nestjs/common';
import type { PortalAction } from '../../../domain';
import { PortalErrorFilter } from './portal-error.filter';

export const PORTAL_CONTROLLER_KEY = 'portal:controller';
export const PORTAL_ACCESS_KEY = 'portal:access';
export const PORTAL_PUBLIC_KEY = 'portal:public';
export const PORTAL_ALLOW_PENDING_PASSWORD_KEY = 'portal:allow-pending-password';

/**
 * Marks a controller as part of the admin portal: PortalAccessGuard then
 * denies every handler that does not declare @PortalAccess or @PortalPublic.
 */
export function PortalController(path: string): ClassDecorator {
  return applyDecorators(Controller(path), SetMetadata(PORTAL_CONTROLLER_KEY, true), UseFilters(PortalErrorFilter));
}

/** Signed-in users whose role can perform every listed action. */
export const PortalAccess = (...actions: PortalAction[]): MethodDecorator => SetMetadata(PORTAL_ACCESS_KEY, actions);

/** No session needed (login, logout). */
export const PortalPublic = (): MethodDecorator => SetMetadata(PORTAL_PUBLIC_KEY, true);

/** Reachable while the user still has to replace a temporary password (me, change-password). */
export const AllowPendingPasswordChange = (): MethodDecorator => SetMetadata(PORTAL_ALLOW_PENDING_PASSWORD_KEY, true);
