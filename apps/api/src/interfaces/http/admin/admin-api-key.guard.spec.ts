import type { ExecutionContext } from '@nestjs/common';
import { ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { AdminApiKeyGuard } from './admin-api-key.guard';

function guardWith(adminApiKey: string): AdminApiKeyGuard {
  return new AdminApiKeyGuard({ get: () => adminApiKey } as unknown as ConfigService);
}

function contextWith(headers: Record<string, string>): ExecutionContext {
  return { switchToHttp: () => ({ getRequest: () => ({ headers }) }) } as unknown as ExecutionContext;
}

describe('AdminApiKeyGuard', () => {
  it('lets a request with the right key through', () => {
    expect(guardWith('k3y').canActivate(contextWith({ 'x-admin-api-key': 'k3y' }))).toBe(true);
  });

  it.each([[{}], [{ 'x-admin-api-key': 'wrong' }], [{ 'x-admin-api-key': 'k3y-longer' }]])(
    'rejects a missing or wrong key (%j)',
    (headers) => {
      expect(() => guardWith('k3y').canActivate(contextWith(headers))).toThrow(UnauthorizedException);
    },
  );

  it('keeps the admin API disabled while ADMIN_API_KEY is not configured', () => {
    expect(() => guardWith('').canActivate(contextWith({ 'x-admin-api-key': '' }))).toThrow(
      ServiceUnavailableException,
    );
  });
});
