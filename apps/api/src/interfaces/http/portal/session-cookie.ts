import type { JwtService } from '@nestjs/jwt';
import type { CookieOptions, Request, Response } from 'express';
import type { User } from '../../../domain';

export const SESSION_COOKIE = 'portal_session';
export const SESSION_TTL_MS = 8 * 60 * 60 * 1000;

/** JWT payload: who, and which session version it was issued for. */
export interface SessionClaims {
  readonly sub: string;
  readonly sv: number;
}

/**
 * httpOnly + SameSite=Strict + same origin (Caddy / Vite proxy) is the CSRF
 * protection; no Domain so the cookie never leaks to sibling subdomains.
 */
export function sessionCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    sameSite: 'strict',
    path: '/portal',
    maxAge: SESSION_TTL_MS,
    secure: process.env.NODE_ENV === 'production',
  };
}

export async function issueSessionCookie(res: Response, jwt: JwtService, user: User): Promise<void> {
  const claims: SessionClaims = { sub: user.id, sv: user.sessionVersion };
  res.cookie(SESSION_COOKIE, await jwt.signAsync({ ...claims }), sessionCookieOptions());
}

export function clearSessionCookie(res: Response): void {
  const { maxAge: _maxAge, ...options } = sessionCookieOptions();
  res.clearCookie(SESSION_COOKIE, options);
}

/** Verified claims of the request's session cookie, or null when missing, expired or forged. */
export async function readSessionClaims(req: Request, jwt: JwtService): Promise<SessionClaims | null> {
  const token = (req.cookies as Record<string, unknown> | undefined)?.[SESSION_COOKIE];
  if (typeof token !== 'string' || !token) {
    return null;
  }
  try {
    const payload = await jwt.verifyAsync<Record<string, unknown>>(token);
    return typeof payload.sub === 'string' && typeof payload.sv === 'number'
      ? { sub: payload.sub, sv: payload.sv }
      : null;
  } catch {
    return null;
  }
}
