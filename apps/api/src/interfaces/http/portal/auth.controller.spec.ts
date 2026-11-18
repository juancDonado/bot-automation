import { BadRequestException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Response } from 'express';
import type { ChangePasswordUseCase, LoginUseCase } from '../../../application';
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
  let controller: AuthController;

  beforeEach(() => {
    login = { execute: jest.fn().mockResolvedValue(aUser()) };
    changePassword = { execute: jest.fn().mockResolvedValue(aUser({ sessionVersion: 1 })) };
    controller = new AuthController(
      login as unknown as LoginUseCase,
      changePassword as unknown as ChangePasswordUseCase,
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
    });
    expect(JSON.stringify(body)).not.toContain('argon2');
  });

  it('rejects a login body without password', async () => {
    await expect(controller.login({ email: 'ana@casanebula.com' }, fakeResponse())).rejects.toThrow(
      BadRequestException,
    );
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
