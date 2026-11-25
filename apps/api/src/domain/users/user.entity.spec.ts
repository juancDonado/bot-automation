import { DomainError } from '../errors/domain.error';
import { UserRole } from './user-role.enum';
import { User, type UserProps } from './user.entity';

function props(overrides: Partial<UserProps> = {}): UserProps {
  return {
    id: 'user_1',
    email: 'ana@casanebula.com',
    name: 'Ana Torres',
    passwordHash: '$argon2id$hash',
    role: UserRole.TENANT_OWNER,
    tenantId: 'tenant_1',
    isActive: true,
    mustChangePassword: true,
    sessionVersion: 0,
    lastLoginAt: null,
    locale: null,
    createdAt: new Date('2026-11-12T00:00:00Z'),
    ...overrides,
  };
}

describe('User', () => {
  it('normalizes the email to trimmed lowercase', () => {
    expect(User.create(props({ email: '  Ana@X.com ' })).email).toBe('ana@x.com');
  });

  it.each([UserRole.TENANT_OWNER, UserRole.TENANT_AGENT])('rejects %s without tenantId', (role) => {
    expect(() => User.create(props({ role, tenantId: null }))).toThrow(DomainError);
  });

  it('rejects a platform admin with a tenantId', () => {
    expect(() => User.create(props({ role: UserRole.PLATFORM_ADMIN, tenantId: 'tenant_1' }))).toThrow(DomainError);
  });

  it('accepts a platform admin without tenantId', () => {
    const admin = User.create(props({ role: UserRole.PLATFORM_ADMIN, tenantId: null }));
    expect(admin.isPlatformAdmin).toBe(true);
  });

  it('rejects an empty name', () => {
    expect(() => User.create(props({ name: '   ' }))).toThrow(DomainError);
  });

  it('rejects an email without @', () => {
    expect(() => User.create(props({ email: 'ana.casanebula.com' }))).toThrow(DomainError);
  });

  it('belongsTo is true only for its own tenant', () => {
    const owner = User.create(props());
    expect(owner.belongsTo('tenant_1')).toBe(true);
    expect(owner.belongsTo('tenant_2')).toBe(false);
  });

  it('belongsTo is false for a platform admin', () => {
    const admin = User.create(props({ role: UserRole.PLATFORM_ADMIN, tenantId: null }));
    expect(admin.belongsTo('tenant_1')).toBe(false);
  });
});
