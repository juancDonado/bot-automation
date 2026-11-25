import type { User as PrismaUser, UserRole as PrismaUserRole } from '@prisma/client';
import { isPortalLocale, User, type UserRole } from '../../../domain';

export function toPrismaUserRole(role: UserRole): PrismaUserRole {
  return role;
}

export function toDomainUser(row: PrismaUser): User {
  return User.create({
    id: row.id,
    email: row.email,
    name: row.name,
    passwordHash: row.passwordHash,
    role: row.role as unknown as UserRole,
    tenantId: row.tenantId,
    isActive: row.isActive,
    mustChangePassword: row.mustChangePassword,
    sessionVersion: row.sessionVersion,
    lastLoginAt: row.lastLoginAt,
    locale: isPortalLocale(row.locale) ? row.locale : null,
    isAvailable: row.isAvailable,
    createdAt: row.createdAt,
  });
}
