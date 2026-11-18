import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import type { User } from '../../../domain';

/** Request augmented by PortalAccessGuard with the signed-in user. */
export interface PortalRequest extends Request {
  portalUser?: User;
}

/** The signed-in portal user, set by PortalAccessGuard. */
export const CurrentUser = createParamDecorator((_data: unknown, context: ExecutionContext): User => {
  const user = context.switchToHttp().getRequest<PortalRequest>().portalUser;
  if (!user) {
    throw new Error('CurrentUser used on a handler PortalAccessGuard did not authenticate.');
  }
  return user;
});
