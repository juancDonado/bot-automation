import type { PasswordHasherPort, TenantRepositoryPort, UserProps, UserRepositoryPort } from '../domain';
import { Tenant, User, UserRole } from '../domain';

/** Test-only builders for portal specs. Excluded from the build (tsconfig.build.json). */

export function aUser(overrides: Partial<UserProps> = {}): User {
  return User.create({
    id: 'user_1',
    email: 'ana@casanebula.com',
    name: 'Ana Torres',
    passwordHash: '$argon2id$stored',
    role: UserRole.TENANT_OWNER,
    tenantId: 'tenant_1',
    isActive: true,
    mustChangePassword: false,
    sessionVersion: 0,
    lastLoginAt: null,
    locale: null,
    createdAt: new Date('2026-11-01T00:00:00Z'),
    ...overrides,
  });
}

export function anAdmin(overrides: Partial<UserProps> = {}): User {
  return aUser({
    id: 'admin_1',
    email: 'admin@local.test',
    role: UserRole.PLATFORM_ADMIN,
    tenantId: null,
    ...overrides,
  });
}

export function aTenant(overrides: { id?: string; isActive?: boolean } = {}): Tenant {
  return Tenant.create({
    id: overrides.id ?? 'tenant_1',
    name: 'Casa Nébula',
    isActive: overrides.isActive ?? true,
    createdAt: new Date('2026-10-01T00:00:00Z'),
  });
}

export function mockUserRepository(): jest.Mocked<UserRepositoryPort> {
  return {
    findById: jest.fn().mockResolvedValue(null),
    findByEmail: jest.fn().mockResolvedValue(null),
    list: jest.fn().mockResolvedValue([]),
    create: jest.fn(),
    save: jest.fn().mockResolvedValue(undefined),
    recordLogin: jest.fn().mockResolvedValue(undefined),
    countPlatformAdmins: jest.fn().mockResolvedValue(0),
  };
}

/** Fake hasher: hash(p) = `hashed:${p}`; verify compares against that. */
export function mockHasher(): jest.Mocked<PasswordHasherPort> {
  return {
    hash: jest.fn((plain: string) => Promise.resolve(`hashed:${plain}`)),
    verify: jest.fn((hash: string, plain: string) => Promise.resolve(hash === `hashed:${plain}`)),
  };
}

export function mockTenantRepository(tenant: Tenant | null = aTenant()): jest.Mocked<TenantRepositoryPort> {
  return {
    findById: jest.fn().mockResolvedValue(tenant),
    findChannelContext: jest.fn().mockResolvedValue(null),
  };
}
