import { timingSafeEqual } from 'node:crypto';
import type { CanActivate, ExecutionContext } from '@nestjs/common';
import { Injectable, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';

export const ADMIN_API_KEY_HEADER = 'x-admin-api-key';

/**
 * Protects the admin API with a shared key (ADMIN_API_KEY) sent in the
 * X-Admin-Api-Key header. Without ADMIN_API_KEY configured the admin API is
 * disabled (503), so it is never open by accident.
 */
@Injectable()
export class AdminApiKeyGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const expected = this.config.get<string>('ADMIN_API_KEY', '');
    if (!expected) {
      throw new ServiceUnavailableException('Admin API is disabled: ADMIN_API_KEY is not configured.');
    }

    const provided = context.switchToHttp().getRequest<Request>().headers[ADMIN_API_KEY_HEADER];
    if (typeof provided !== 'string' || !sameSecret(provided, expected)) {
      throw new UnauthorizedException('Invalid or missing admin API key.');
    }
    return true;
  }
}

function sameSecret(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}
