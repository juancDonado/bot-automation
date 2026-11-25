import { BadRequestException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Response } from 'express';
import type {
  ChangePasswordUseCase,
  LoginUseCase,
  SetUserAvailabilityUseCase,
  SetUserLocaleUseCase,
} from '../../../application';
import { aUser } from '../../../testing/portal-fixtures';
import { AuthController } from './auth.controller';
import { SESSION_COOKIE } from './session-cookie';

function fakeResponse(): Response & { cookie: jest.Mock; clearCookie: jest.Mock } {
  return { cookie: jest.fn(), clearCookie: jest.fn() } as unknown as Response & {
    cookie: jest.Mock;
    clearCookie: jest.Mock;
  };
}

describe('AuthController', () => {
  const jwt = new JwtService({ secret: 'test-secret', signOptions: { expiresIn: '8h' } });
  let login: jest.Mocked<Pick<LoginUseCase, 'execute'>>;
  let changePassword: jest.Mocked<Pick<ChangePasswordUseCase, 'execute'>>;
  let setLocale: jest.Mocked<Pick<SetUserLocaleUseCase, 'execute'>>;
  let setAvailability: jest.Mocked<Pick<SetUserAvailabilityUseCase, 'execute'>>;
  let controller: AuthController;

  beforeEach(() => {
    login = { execute: jest.fn().mockResolvedValue(aUser()) };
    changePassword = { execute: jest.fn().mockResolvedValue(aUser({ sessionVersion: 1 })) };
    setLocale = { execute: jest.fn().mockResolvedValue(aUser({ locale: 'en' })) };
    setAvailability = { execute: jest.fn().mockResolvedValue(aUser({ isAvailable: true })) };
    controller = new AuthController(
      login as unknown as LoginUseCase,
      changePassword as unknown as ChangePasswordUseCase,
      setLocale as unknown as SetUserLocaleUseCase,
      setAvailability as unknown as SetUserAvailabilityUseCase,
      jwt,
    );
  });

  it('logs in, sets the session cookie and never returns the password hash', async () => {
    const res = fakeResponse();

    const body = await controller.login({ email: 'ana@casanebula.com', password: 'whatever-pass' }, res);

    expect(res.cookie).toHaveBeenCalledWith(SESSION_COOKIE, expect.any(String), expect.any(Object));
    expect(body.user).toEqual({
      id: 'user_1',
      email: 'ana@casanebula.com',
      name: 'Ana Torres',
      role: 'TENANT_OWNER',
      tenantId: 'tenant_1',
      mustChangePassword: false,
      locale: null,
      isAvailable: false,
    });
    expect(JSON.stringify(body)).not.toContain('argon2');
  });

  it('rejects a login body without password', async () => {
    await expect(controller.login({ email: 'ana@casanebula.com' }, fakeResponse())).rejects.toThrow(
      BadRequestException,
    );
  });

  it('saves the portal language of the signed-in user', async () => {
    const body = await controller.updateMe(aUser(), { locale: 'en' });

    expect(setLocale.execute).toHaveBeenCalledWith('user_1', 'en');
    expect(body.user.locale).toBe('en');
  });

  it('accepts null to follow the browser and rejects other languages with 400', async () => {
    await controller.updateMe(aUser(), { locale: null });
    expect(setLocale.execute).toHaveBeenCalledWith('user_1', null);

    await expect(controller.updateMe(aUser(), { locale: 'fr' })).rejects.toThrow(BadRequestException);
    await expect(controller.updateMe(aUser(), { locale: 'es', role: 'PLATFORM_ADMIN' })).rejects.toThrow(
      BadRequestException,
    );
  });

  it('marks the signed-in user available for conversations', async () => {
    const body = await controller.updateMe(aUser(), { isAvailable: true });

    expect(setAvailability.execute).toHaveBeenCalledWith('user_1', true);
    expect(setLocale.execute).not.toHaveBeenCalled();
    expect(body.user.isAvailable).toBe(true);
  });

  it('rejects an empty change with 400', async () => {
    await expect(controller.updateMe(aUser(), {})).rejects.toThrow(BadRequestException);
  });

  it('clears the cookie on logout', () => {
    const res = fakeResponse();

    controller.logout(res);

    expect(res.clearCookie).toHaveBeenCalledWith(SESSION_COOKIE, expect.objectContaining({ path: '/portal' }));
  });

  it('issues a fresh cookie after changing the password', async () => {
    const res = fakeResponse();

    const body = await controller.changePassword(
      aUser(),
      { currentPassword: 'old-password-1', newPassword: 'new-password-12' },
      res,
    );

    expect(changePassword.execute).toHaveBeenCalledWith('user_1', 'old-password-1', 'new-password-12');
    expect(res.cookie).toHaveBeenCalledTimes(1);
    expect(body.user.id).toBe('user_1');
  });
});
