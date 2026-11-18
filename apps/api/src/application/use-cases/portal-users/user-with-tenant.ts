import type { TenantRepositoryPort, User } from '../../../domain';

/** A user plus the name of their company (null for platform admins), as the portal lists them. */
export interface UserWithTenant {
  readonly user: User;
  readonly tenantName: string | null;
}

/** Looks each distinct company up once. */
export async function withTenantNames(
  users: readonly User[],
  tenants: TenantRepositoryPort,
): Promise<UserWithTenant[]> {
  const ids = [...new Set(users.map((user) => user.tenantId).filter((id): id is string => id !== null))];
  const names = new Map(
    await Promise.all(ids.map(async (id) => [id, (await tenants.findById(id))?.name ?? null] as const)),
  );
  return users.map((user) => ({ user, tenantName: user.tenantId ? (names.get(user.tenantId) ?? null) : null }));
}
