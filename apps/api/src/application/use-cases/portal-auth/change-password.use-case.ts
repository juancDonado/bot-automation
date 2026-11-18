import { Inject, Injectable } from '@nestjs/common';
import type { PasswordHasherPort, User, UserRepositoryPort } from '../../../domain';
import { InvalidCredentialsError, SessionInvalidError, WeakPasswordError } from '../../errors/portal.errors';
import { PASSWORD_HASHER_PORT, USER_REPOSITORY_PORT } from '../../ports/injection-tokens';
import { assertStrongPassword } from './password-policy';

@Injectable()
export class ChangePasswordUseCase {
  constructor(
    @Inject(USER_REPOSITORY_PORT) private readonly users: UserRepositoryPort,
    @Inject(PASSWORD_HASHER_PORT) private readonly hasher: PasswordHasherPort,
  ) {}

  /** Bumps sessionVersion: every other open session of the user ends; the caller issues a new cookie. */
  async execute(userId: string, currentPassword: string, newPassword: string): Promise<User> {
    const user = await this.users.findById(userId);
    if (!user) {
      throw new SessionInvalidError();
    }
    if (!(await this.hasher.verify(user.passwordHash, currentPassword))) {
      throw new InvalidCredentialsError();
    }
    assertStrongPassword(newPassword);
    if (newPassword === currentPassword) {
      throw new WeakPasswordError('The new password must be different from the current one.');
    }

    const updated = user.with({
      passwordHash: await this.hasher.hash(newPassword),
      mustChangePassword: false,
      sessionVersion: user.sessionVersion + 1,
    });
    await this.users.save(updated, user.sessionVersion);
    return updated;
  }
}
