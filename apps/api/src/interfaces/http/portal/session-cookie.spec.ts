import { JwtService } from '@nestjs/jwt';
import type { Request, Response } from 'express';
import { aUser } from '../../../testing/portal-fixtures';
import { issueSessionCookie, readSessionClaims, SESSION_COOKIE, sessionCookieOptions } from './session-cookie';

const EIGHT_HOURS_MS = 8 * 60 * 60 * 1000;

describe('session cookie', () => {
  const jwt = new JwtService({ secret: 'test-secret', signOptions: { expiresIn: '8h' } });
  const originalEnv = process.env.NODE_ENV;

  afterEach(() => {
    process.env.NODE_ENV = originalEnv;
  });

  it('is httpOnly, SameSite=Strict, scoped to /portal, lasts 8 hours and has no domain', () => {
    process.env.NODE_ENV = 'development';

    expect(sessionCookieOptions()).toEqual({
      httpOnly: true,
      sameSite: 'strict',
      path: '/portal',
      maxAge: EIGHT_HOURS_MS,
      secure: false,
    });
  });

  it('is Secure only in production', () => {
    process.env.NODE_ENV = 'production';

    expect(sessionCookieOptions().secure).toBe(true);
  });

  it('carries the user id and session version, readable back from the request', async () => {
    const res = { cookie: jest.fn() } as unknown as Response;
    await issueSessionCookie(res, jwt, aUser({ id: 'user_9', sessionVersion: 3 }));

    const [name, token] = (res.cookie as jest.Mock).mock.calls[0] as [string, string];
    expect(name).toBe(SESSION_COOKIE);

    const req = { cookies: { [SESSION_COOKIE]: token } } as unknown as Request;
    await expect(readSessionClaims(req, jwt)).resolves.toEqual({ sub: 'user_9', sv: 3 });
  });

  it('reads no claims from a missing or forged cookie', async () => {
    const forged = await new JwtService({ secret: 'other' }).signAsync({ sub: 'user_1', sv: 0 });

    await expect(readSessionClaims({ cookies: {} } as unknown as Request, jwt)).resolves.toBeNull();
    await expect(
      readSessionClaims({ cookies: { [SESSION_COOKIE]: forged } } as unknown as Request, jwt),
    ).resolves.toBeNull();
  });
});
