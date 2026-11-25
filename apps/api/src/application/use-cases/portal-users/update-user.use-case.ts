import { Inject, Injectable } from '@nestjs/common';
import type { TenantRepositoryPort, User, UserRepositoryPort, UserRole } from '../../../domain';
import { DomainError, UserRole as Role } from '../../../domain';
import { TenantNotFoundError } from '../../errors/application.error';
import { UserNotFoundError } from '../../errors/portal.errors';
import { TENANT_REPOSITORY_PORT, USER_REPOSITORY_PORT } from '../../ports/injection-tokens';
import type { UserWithTenant } from './user-with-tenant';

export interface UserPatch {
  readonly name?: string;
  readonly role?: UserRole;
  readonly tenantId?: string | null;
  readonly isActive?: boolean;
}

/**
 * Edits a user. Changing what they may access (role, company, active)
 * bumps sessionVersion, so their open sessions end on the next request.
 */
@Injectable()
export class UpdateUserUseCase {
  constructor(
    @Inject(USER_REPOSITORY_PORT) private readonly users: UserRepositoryPort,
    @Inject(TENANT_REPOSITORY_PORT) private readonly tenants: TenantRepositoryPort,
  ) {}

  async execute(actor: User, userId: string, patch: UserPatch): Promise<UserWithTenant> {
    const current = await this.users.findById(userId);
    if (!current) throw new UserNotFoundError(userId);
    if (actor.id === userId && (patch.isActive === false || (patch.role && patch.role !== Role.PLATFORM_ADMIN))) {
      throw new DomainError('CANNOT_CHANGE_OWN_ACCESS', 'You cannot deactivate yourself or drop your own admin role.');
    }

    const changes = Object.fromEntries(Object.entries(patch).filter(([, value]) => value !== undefined)) as UserPatch;
    const accessChanged =
      (changes.role !== undefined && changes.role !== current.role) ||
      (changes.tenantId !== undefined && changes.tenantId !== current.tenantId) ||
      (changes.isActive !== undefined && changes.isActive !== current.isActive);
    const updated = current.with({
      ...changes,
      ...(accessChanged && { sessionVersion: current.sessionVersion + 1 }),
    });

    const tenant = updated.tenantId ? await this.tenants.findById(updated.tenantId) : null;
    if (updated.tenantId && !tenant) throw new TenantNotFoundError(updated.tenantId);

    await this.users.save(updated, current.sessionVersion);
    return { user: updated, tenantName: tenant?.name ?? null };
  }
}
