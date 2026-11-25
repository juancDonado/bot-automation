import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { ResolveSessionUserUseCase, SessionInvalidError } from '../../../application';
import type { PortalAction, User } from '../../../domain';
import { canPerform } from '../../../domain';
import type { PortalRequest } from './current-user.decorator';
import {
  PORTAL_ACCESS_KEY,
  PORTAL_ALLOW_PENDING_PASSWORD_KEY,
  PORTAL_CONTROLLER_KEY,
  PORTAL_PUBLIC_KEY,
} from './portal-access.decorator';
import { errorBody } from './error-body';
import { readSessionClaims } from './session-cookie';

/**
 * The single authorization point of the portal (registered as APP_GUARD; it
 * ignores routes outside @PortalController). Deny-by-default: a portal
 * handler without @PortalAccess or @PortalPublic is forbidden. Another
 * tenant's route answers 404 so tenants cannot probe each other's ids.
 */
@Injectable()
export class PortalAccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly resolveSessionUser: ResolveSessionUserUseCase,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (!this.reflector.getAllAndOverride<boolean>(PORTAL_CONTROLLER_KEY, targets)) {
      return true;
    }
    if (this.reflector.get<boolean>(PORTAL_PUBLIC_KEY, context.getHandler())) {
      return true;
    }
    const actions = this.reflector.get<PortalAction[] | undefined>(PORTAL_ACCESS_KEY, context.getHandler());
    if (!actions) {
      throw new ForbiddenException(errorBody('FORBIDDEN', 'This portal endpoint declares no access rule.'));
    }

    const request = context.switchToHttp().getRequest<PortalRequest>();
    const user = await this.authenticate(request);

    const allowPending = this.reflector.get<boolean>(PORTAL_ALLOW_PENDING_PASSWORD_KEY, context.getHandler());
    if (user.mustChangePassword && !allowPending) {
      throw new ForbiddenException(errorBody('PASSWORD_CHANGE_REQUIRED', 'Change your temporary password first.'));
    }
    if (!actions.every((action) => canPerform(user.role, action))) {
      throw new ForbiddenException(errorBody('FORBIDDEN', 'Your role cannot perform this action.'));
    }
    const tenantId = (request.params as Record<string, string | undefined>).tenantId;
    if (tenantId !== undefined && !user.isPlatformAdmin && !user.belongsTo(tenantId)) {
      throw new NotFoundException(errorBody('COMPANY_NOT_FOUND', `Tenant "${tenantId}" was not found.`));
    }

    request.portalUser = user;
    return true;
  }

  private async authenticate(request: PortalRequest): Promise<User> {
    const claims = await readSessionClaims(request, this.jwt);
    if (!claims) {
      throw new UnauthorizedException(errorBody('SESSION_INVALID', 'Sign in to use the portal.'));
    }
    try {
      return await this.resolveSessionUser.execute(claims.sub, claims.sv);
    } catch (error) {
      if (error instanceof SessionInvalidError) {
        throw new UnauthorizedException(errorBody(error.code, error.message));
      }
      throw error;
    }
  }
}
