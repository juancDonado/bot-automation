import type { User as PrismaUser } from '@prisma/client';
import { UserRole } from '../../../domain';
import { toDomainUser } from './user.mapper';

const ROW: PrismaUser = {
  id: 'user_1',
  email: 'ana@x.com',
  name: 'Ana',
  passwordHash: '$argon2id$h',
  role: 'TENANT_AGENT',
  tenantId: 'tenant_1',
  isActive: false,
  mustChangePassword: true,
  sessionVersion: 3,
  lastLoginAt: new Date('2026-11-01T00:00:00Z'),
  locale: 'en',
  isAvailable: true,
  createdAt: new Date('2026-10-01T00:00:00Z'),
  updatedAt: new Date('2026-11-01T00:00:00Z'),
};

describe('toDomainUser', () => {
  it('maps every column of a Prisma user row', () => {
    const user = toDomainUser(ROW);

    expect(user.id).toBe('user_1');
    expect(user.email).toBe('ana@x.com');
    expect(user.name).toBe('Ana');
    expect(user.passwordHash).toBe('$argon2id$h');
    expect(user.role).toBe(UserRole.TENANT_AGENT);
    expect(user.tenantId).toBe('tenant_1');
    expect(user.isActive).toBe(false);
    expect(user.isAvailable).toBe(true);
    expect(user.mustChangePassword).toBe(true);
    expect(user.sessionVersion).toBe(3);
    expect(user.lastLoginAt).toEqual(new Date('2026-11-01T00:00:00Z'));
    expect(user.locale).toBe('en');
    expect(user.createdAt).toEqual(new Date('2026-10-01T00:00:00Z'));
  });

  it('ignores a stored language the portal does not support', () => {
    expect(toDomainUser({ ...ROW, locale: 'fr' }).locale).toBeNull();
  });
});
