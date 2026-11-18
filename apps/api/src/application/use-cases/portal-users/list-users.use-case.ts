import { Inject, Injectable } from '@nestjs/common';
import type { TenantRepositoryPort, UserRepositoryPort } from '../../../domain';
import { TENANT_REPOSITORY_PORT, USER_REPOSITORY_PORT } from '../../ports/injection-tokens';
import { type UserWithTenant, withTenantNames } from './user-with-tenant';

/** Portal users, optionally only those of one company. */
@Injectable()
export class ListUsersUseCase {
  constructor(
    @Inject(USER_REPOSITORY_PORT) private readonly users: UserRepositoryPort,
    @Inject(TENANT_REPOSITORY_PORT) private readonly tenants: TenantRepositoryPort,
  ) {}

  async execute(filter: { readonly tenantId?: string }): Promise<UserWithTenant[]> {
    return withTenantNames(await this.users.list(filter), this.tenants);
  }
}
