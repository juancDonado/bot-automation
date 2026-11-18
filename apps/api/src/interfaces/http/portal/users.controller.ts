import { Body, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { CreateUserUseCase, ListUsersUseCase, ResetPasswordUseCase, UpdateUserUseCase } from '../../../application';
import type { User } from '../../../domain';
import { UserRole } from '../../../domain';
import { CurrentUser } from './current-user.decorator';
import { parseInput } from './parse-input.util';
import { PortalAccess, PortalController } from './portal-access.decorator';

/** A portal user as the admin sees it. Never carries the password hash. */
export interface UserView {
  readonly id: string;
  readonly email: string;
  readonly name: string;
  readonly role: UserRole;
  readonly tenantId: string | null;
  readonly tenantName: string | null;
  readonly isActive: boolean;
  readonly mustChangePassword: boolean;
  readonly lastLoginAt: string | null;
}

function toUserView({ user, tenantName }: { user: User; tenantName: string | null }): UserView {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    tenantId: user.tenantId,
    tenantName,
    isActive: user.isActive,
    mustChangePassword: user.mustChangePassword,
    lastLoginAt: user.lastLoginAt?.toISOString() ?? null,
  };
}

const listQuerySchema = z.object({ tenantId: z.string().max(100).optional() });

const createBodySchema = z
  .object({
    email: z.string().trim().email().max(254),
    name: z.string().max(120),
    role: z.nativeEnum(UserRole),
    tenantId: z.string().max(100).nullable(),
  })
  .strict();

const updateBodySchema = z
  .object({
    name: z.string().max(120),
    role: z.nativeEnum(UserRole),
    tenantId: z.string().max(100).nullable(),
    isActive: z.boolean(),
  })
  .partial()
  .strict();

/** Portal users: only the platform admin creates and manages them. */
@PortalController('portal/users')
export class UsersController {
  constructor(
    private readonly listUsers: ListUsersUseCase,
    private readonly createUser: CreateUserUseCase,
    private readonly updateUser: UpdateUserUseCase,
    private readonly resetPassword: ResetPasswordUseCase,
  ) {}

  @Get()
  @PortalAccess('users.manage')
  async list(@Query() query: unknown): Promise<{ users: UserView[] }> {
    const { tenantId } = parseInput(listQuerySchema, query);
    const users = await this.listUsers.execute(tenantId ? { tenantId } : {});
    return { users: users.map(toUserView) };
  }

  @Post()
  @PortalAccess('users.manage')
  async create(@Body() body: unknown): Promise<{ user: UserView; temporaryPassword: string }> {
    const created = await this.createUser.execute(parseInput(createBodySchema, body));
    return { user: toUserView(created), temporaryPassword: created.temporaryPassword };
  }

  @Patch(':userId')
  @PortalAccess('users.manage')
  async update(
    @CurrentUser() actor: User,
    @Param('userId') userId: string,
    @Body() body: unknown,
  ): Promise<{ user: UserView }> {
    return { user: toUserView(await this.updateUser.execute(actor, userId, parseInput(updateBodySchema, body))) };
  }

  @Post(':userId/reset-password')
  @HttpCode(200)
  @PortalAccess('users.manage')
  async reset(@Param('userId') userId: string): Promise<{ temporaryPassword: string }> {
    return this.resetPassword.execute(userId);
  }
}
