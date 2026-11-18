import { Inject, Injectable } from '@nestjs/common';
import type { TenantRepositoryPort, User, UserRepositoryPort } from '../../../domain';
import { SessionInvalidError } from '../../errors/portal.errors';
import { TENANT_REPOSITORY_PORT, USER_REPOSITORY_PORT } from '../../ports/injection-tokens';

/**
 * Turns session claims into the current user on every request, so a
 * deactivated user or tenant, or a bumped sessionVersion (password reset,
 * role change), cuts access on the very next request.
 */
@Injectable()
export class ResolveSessionUserUseCase {
  constructor(
    @Inject(USER_REPOSITORY_PORT) private readonly users: UserRepositoryPort,
    @Inject(TENANT_REPOSITORY_PORT) private readonly tenants: TenantRepositoryPort,
  ) {}

  async execute(userId: string, sessionVersion: number): Promise<User> {
    const user = await this.users.findById(userId);
    if (!user || !user.isActive || user.sessionVersion !== sessionVersion) {
      throw new SessionInvalidError();
    }
    if (user.tenantId !== null) {
      const tenant = await this.tenants.findById(user.tenantId);
      if (!tenant?.isActive) {
        throw new SessionInvalidError();
      }
    }
    return user;
  }
}
