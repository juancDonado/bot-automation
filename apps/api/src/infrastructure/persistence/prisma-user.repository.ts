import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { EmailAlreadyInUseError, UserChangedConcurrentlyError } from '../../application';
import type { NewUser, User, UserRepositoryPort } from '../../domain';
import { UserRole } from '../../domain';
import { PrismaService } from '../prisma/prisma.service';
import { toDomainUser, toPrismaUserRole } from './mappers/user.mapper';

@Injectable()
export class PrismaUserRepository implements UserRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async findById(id: string): Promise<User | null> {
    const row = await this.prisma.user.findUnique({ where: { id } });
    return row ? toDomainUser(row) : null;
  }

  async findByEmail(email: string): Promise<User | null> {
    const row = await this.prisma.user.findUnique({ where: { email } });
    return row ? toDomainUser(row) : null;
  }

  async list(filter: { readonly tenantId?: string }): Promise<readonly User[]> {
    const rows = await this.prisma.user.findMany({
      where: filter.tenantId ? { tenantId: filter.tenantId } : {},
      orderBy: [{ tenantId: 'asc' }, { name: 'asc' }],
    });
    return rows.map(toDomainUser);
  }

  async create(user: NewUser): Promise<User> {
    try {
      const row = await this.prisma.user.create({
        data: {
          email: user.email,
          name: user.name,
          passwordHash: user.passwordHash,
          role: toPrismaUserRole(user.role),
          tenantId: user.tenantId,
          isActive: user.isActive,
          mustChangePassword: user.mustChangePassword,
        },
      });
      return toDomainUser(row);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new EmailAlreadyInUseError(user.email);
      }
      throw error;
    }
  }

  async save(user: User, expectedSessionVersion: number): Promise<void> {
    try {
      const { count } = await this.prisma.user.updateMany({
        where: { id: user.id, sessionVersion: expectedSessionVersion },
        data: {
          email: user.email,
          name: user.name,
          passwordHash: user.passwordHash,
          role: toPrismaUserRole(user.role),
          tenantId: user.tenantId,
          isActive: user.isActive,
          mustChangePassword: user.mustChangePassword,
          sessionVersion: user.sessionVersion,
          lastLoginAt: user.lastLoginAt,
          locale: user.locale,
          isAvailable: user.isAvailable,
        },
      });
      if (count === 0) throw new UserChangedConcurrentlyError(user.id);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new EmailAlreadyInUseError(user.email);
      }
      throw error;
    }
  }

  async recordLogin(userId: string, at: Date): Promise<void> {
    await this.prisma.user.update({ where: { id: userId }, data: { lastLoginAt: at } });
  }

  countPlatformAdmins(): Promise<number> {
    return this.prisma.user.count({ where: { role: toPrismaUserRole(UserRole.PLATFORM_ADMIN) } });
  }
}
