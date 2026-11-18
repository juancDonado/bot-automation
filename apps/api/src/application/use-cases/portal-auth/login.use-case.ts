import { Inject, Injectable, Optional } from '@nestjs/common';
import type { Clock, PasswordHasherPort, TenantRepositoryPort, User, UserRepositoryPort } from '../../../domain';
import { normalizeEmail, systemClock } from '../../../domain';
import { InvalidCredentialsError } from '../../errors/portal.errors';
import {
  CLOCK,
  PASSWORD_HASHER_PORT,
  TENANT_REPOSITORY_PORT,
  USER_REPOSITORY_PORT,
} from '../../ports/injection-tokens';

@Injectable()
export class LoginUseCase {
  /** Hash checked when the email is unknown, so both paths take about the same time. */
  private dummyHash?: Promise<string>;

  constructor(
    @Inject(USER_REPOSITORY_PORT) private readonly users: UserRepositoryPort,
    @Inject(PASSWORD_HASHER_PORT) private readonly hasher: PasswordHasherPort,
    @Inject(TENANT_REPOSITORY_PORT) private readonly tenants: TenantRepositoryPort,
    @Optional() @Inject(CLOCK) private readonly clock: Clock = systemClock,
  ) {}

  async execute(email: string, password: string): Promise<User> {
    const user = await this.users.findByEmail(normalizeEmail(email));
    if (!user) {
      this.dummyHash ??= this.hasher.hash('timing-equalizer-password');
      await this.hasher.verify(await this.dummyHash, password);
      throw new InvalidCredentialsError();
    }

    const passwordOk = await this.hasher.verify(user.passwordHash, password);
    if (!passwordOk || !user.isActive || !(await this.tenantIsActive(user))) {
      throw new InvalidCredentialsError();
    }

    const at = this.clock();
    await this.users.recordLogin(user.id, at);
    return user.with({ lastLoginAt: at });
  }

  private async tenantIsActive(user: User): Promise<boolean> {
    if (user.tenantId === null) {
      return true;
    }
    const tenant = await this.tenants.findById(user.tenantId);
    return tenant?.isActive === true;
  }
}
