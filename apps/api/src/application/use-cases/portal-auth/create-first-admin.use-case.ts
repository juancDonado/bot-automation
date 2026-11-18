import { Inject, Injectable } from '@nestjs/common';
import type { PasswordHasherPort, User, UserRepositoryPort } from '../../../domain';
import { normalizeEmail, UserRole } from '../../../domain';
import { AdminAlreadyExistsError } from '../../errors/portal.errors';
import { PASSWORD_HASHER_PORT, USER_REPOSITORY_PORT } from '../../ports/injection-tokens';
import { assertStrongPassword } from './password-policy';

export interface CreateFirstAdminInput {
  readonly email: string;
  readonly name: string;
  readonly password: string;
}

/** Bootstraps the portal: creates the first platform admin (`pnpm admin:create`). */
@Injectable()
export class CreateFirstAdminUseCase {
  constructor(
    @Inject(USER_REPOSITORY_PORT) private readonly users: UserRepositoryPort,
    @Inject(PASSWORD_HASHER_PORT) private readonly hasher: PasswordHasherPort,
  ) {}

  async execute(input: CreateFirstAdminInput): Promise<User> {
    assertStrongPassword(input.password);
    if ((await this.users.countPlatformAdmins()) > 0) {
      throw new AdminAlreadyExistsError();
    }
    return this.users.create({
      email: normalizeEmail(input.email),
      name: input.name.trim(),
      passwordHash: await this.hasher.hash(input.password),
      role: UserRole.PLATFORM_ADMIN,
      tenantId: null,
      isActive: true,
      mustChangePassword: false,
    });
  }
}
