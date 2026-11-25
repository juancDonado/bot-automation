import { ForbiddenException, NotFoundException, UnauthorizedException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { ResolveSessionUserUseCase } from '../../../application';
import type { User } from '../../../domain';
import { UserRole } from '../../../domain';
import { aTenant, aUser, anAdmin, mockTenantRepository, mockUserRepository } from '../../../testing/portal-fixtures';
import { AllowPendingPasswordChange, PortalAccess, PortalController, PortalPublic } from './portal-access.decorator';
import { PortalAccessGuard } from './portal-access.guard';
import { SESSION_COOKIE } from './session-cookie';

@PortalController('portal/test')
class TestController {
  undeclared(): void {}

  @PortalPublic()
  open(): void {}

  @PortalAccess('conversations.read')
  read(): void {}

  @PortalAccess('channels.manage')
  manageChannels(): void {}

  @PortalAccess('tenant.read')
  @AllowPendingPasswordChange()
  me(): void {}
}

class NotPortalController {
  webhook(): void {}
}

describe('PortalAccessGuard', () => {
  const jwt = new JwtService({ secret: 'test-secret', signOptions: { expiresIn: '8h' } });
  let users: ReturnType<typeof mockUserRepository>;
  let tenants: ReturnType<typeof mockTenantRepository>;
  let guard: PortalAccessGuard;

  beforeEach(() => {
    users = mockUserRepository();
    tenants = mockTenantRepository();
    guard = new PortalAccessGuard(new Reflector(), jwt, new ResolveSessionUserUseCase(users, tenants));
  });

  async function cookieFor(user: User): Promise<string> {
    return jwt.signAsync({ sub: user.id, sv: user.sessionVersion });
  }

  function contextFor(
    handler: keyof TestController | 'webhook',
    options: { token?: string; params?: Record<string, string> } = {},
  ): { context: ExecutionContext; request: Record<string, unknown> } {
    const request: Record<string, unknown> = {
      cookies: options.token ? { [SESSION_COOKIE]: options.token } : {},
      params: options.params ?? {},
    };
    const target = handler === 'webhook' ? NotPortalController : TestController;
    const context = {
      getClass: () => target,
      getHandler: () => (target.prototype as unknown as Record<string, unknown>)[handler],
      switchToHttp: () => ({ getRequest: () => request }),
    } as unknown as ExecutionContext;
    return { context, request };
  }

  async function signedIn(user: User, handler: keyof TestController, params?: Record<string, string>) {
    users.findById.mockResolvedValue(user);
    return contextFor(handler, { token: await cookieFor(user), params });
  }

  it('ignores routes outside the portal', async () => {
    await expect(guard.canActivate(contextFor('webhook').context)).resolves.toBe(true);
  });

  it('denies with 403 a portal handler that declares no access', async () => {
    const { context } = await signedIn(anAdmin(), 'undeclared');

    await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException);
  });

  it('lets @PortalPublic through without a cookie', async () => {
    await expect(guard.canActivate(contextFor('open').context)).resolves.toBe(true);
  });

  it('answers 401 without cookie', async () => {
    await expect(guard.canActivate(contextFor('read').context)).rejects.toThrow(UnauthorizedException);
    await expect(guard.canActivate(contextFor('read').context)).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'SESSION_INVALID' }),
    });
  });

  it('answers 401 with a forged JWT', async () => {
    const forged = await new JwtService({ secret: 'other' }).signAsync({ sub: 'user_1', sv: 0 });

    await expect(guard.canActivate(contextFor('read', { token: forged }).context)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('answers 401 when the user was deactivated after login', async () => {
    const token = await cookieFor(aUser());
    users.findById.mockResolvedValue(aUser({ isActive: false }));

    await expect(guard.canActivate(contextFor('read', { token }).context)).rejects.toThrow(UnauthorizedException);
  });

  it('answers 401 when the tenant was deactivated after login', async () => {
    const { context } = await signedIn(aUser(), 'read', { tenantId: 'tenant_1' });
    tenants.findById.mockResolvedValue(aTenant({ isActive: false }));

    await expect(guard.canActivate(context)).rejects.toThrow(UnauthorizedException);
  });

  it('answers 401 when sessionVersion changed (password reset)', async () => {
    const token = await cookieFor(aUser({ sessionVersion: 0 }));
    users.findById.mockResolvedValue(aUser({ sessionVersion: 1 }));

    await expect(guard.canActivate(contextFor('read', { token }).context)).rejects.toThrow(UnauthorizedException);
  });

  it('answers 403 PASSWORD_CHANGE_REQUIRED unless the handler allows it', async () => {
    const pending = aUser({ mustChangePassword: true });
    const { context } = await signedIn(pending, 'read', { tenantId: 'tenant_1' });

    await expect(guard.canActivate(context)).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'PASSWORD_CHANGE_REQUIRED' }),
    });
    await expect(guard.canActivate((await signedIn(pending, 'me')).context)).resolves.toBe(true);
  });

  it('answers 403 when an agent calls a channels.manage handler', async () => {
    const agent = aUser({ role: UserRole.TENANT_AGENT });
    const { context } = await signedIn(agent, 'manageChannels', { tenantId: 'tenant_1' });

    await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException);
    await expect(guard.canActivate(context)).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'FORBIDDEN' }),
    });
  });

  it('answers 404 when an owner of tenant A calls a route of tenant B', async () => {
    const { context } = await signedIn(aUser({ tenantId: 'tenant_A' }), 'read', { tenantId: 'tenant_B' });

    await expect(guard.canActivate(context)).rejects.toThrow(NotFoundException);
    await expect(guard.canActivate(context)).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'COMPANY_NOT_FOUND' }),
    });
  });

  it('lets a platform admin into any tenant route and exposes the user on the request', async () => {
    const { context, request } = await signedIn(anAdmin(), 'manageChannels', { tenantId: 'tenant_B' });

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect((request.portalUser as User).id).toBe('admin_1');
  });

  it('lets an owner into its own tenant', async () => {
    const { context } = await signedIn(aUser({ tenantId: 'tenant_A' }), 'read', { tenantId: 'tenant_A' });

    await expect(guard.canActivate(context)).resolves.toBe(true);
  });
});
