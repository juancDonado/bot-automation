import { Inject, Injectable } from '@nestjs/common';
import type {
  CredentialGeneratorPort,
  NewUser,
  PasswordHasherPort,
  TenantRepositoryPort,
  User,
  UserRepositoryPort,
  UserRole,
} from '../../../domain';
import { normalizeEmail, User as UserEntity } from '../../../domain';
import { TenantNotFoundError } from '../../errors/application.error';
import {
  CREDENTIAL_GENERATOR_PORT,
  PASSWORD_HASHER_PORT,
  TENANT_REPOSITORY_PORT,
  USER_REPOSITORY_PORT,
} from '../../ports/injection-tokens';

export interface CreateUserInput {
  readonly email: string;
  readonly name: string;
  readonly role: UserRole;
  readonly tenantId: string | null;
}

export interface CreatedUser {
  readonly user: User;
  readonly tenantName: string | null;
  /** Shown once to the platform admin; only its hash is stored. */
  readonly temporaryPassword: string;
}

/** The platform admin creates every user, with a temporary password they must change. */
@Injectable()
export class CreateUserUseCase {
  constructor(
    @Inject(USER_REPOSITORY_PORT) private readonly users: UserRepositoryPort,
    @Inject(PASSWORD_HASHER_PORT) private readonly hasher: PasswordHasherPort,
    @Inject(CREDENTIAL_GENERATOR_PORT) private readonly generator: CredentialGeneratorPort,
    @Inject(TENANT_REPOSITORY_PORT) private readonly tenants: TenantRepositoryPort,
  ) {}

  async execute(input: CreateUserInput): Promise<CreatedUser> {
    // Validates the role/company invariants before touching anything.
    UserEntity.create({
      ...input,
      id: 'new',
      passwordHash: '-',
      isActive: true,
      mustChangePassword: true,
      sessionVersion: 0,
      lastLoginAt: null,
      locale: null,
      createdAt: new Date(),
    });
    const tenant = input.tenantId ? await this.tenants.findById(input.tenantId) : null;
    if (input.tenantId && !tenant) throw new TenantNotFoundError(input.tenantId);

    const temporaryPassword = this.generator.temporaryPassword();
    const newUser: NewUser = {
      email: normalizeEmail(input.email),
      name: input.name.trim(),
      passwordHash: await this.hasher.hash(temporaryPassword),
      role: input.role,
      tenantId: input.tenantId,
      isActive: true,
      mustChangePassword: true,
    };
    const user = await this.users.create(newUser);
    return { user, tenantName: tenant?.name ?? null, temporaryPassword };
  }
}
