import { Inject, Injectable } from '@nestjs/common';
import type { CredentialGeneratorPort, PasswordHasherPort, UserRepositoryPort } from '../../../domain';
import { UserNotFoundError } from '../../errors/portal.errors';
import { CREDENTIAL_GENERATOR_PORT, PASSWORD_HASHER_PORT, USER_REPOSITORY_PORT } from '../../ports/injection-tokens';

/** New temporary password (to be changed on next login); every open session ends. */
@Injectable()
export class ResetPasswordUseCase {
  constructor(
    @Inject(USER_REPOSITORY_PORT) private readonly users: UserRepositoryPort,
    @Inject(PASSWORD_HASHER_PORT) private readonly hasher: PasswordHasherPort,
    @Inject(CREDENTIAL_GENERATOR_PORT) private readonly generator: CredentialGeneratorPort,
  ) {}

  async execute(userId: string): Promise<{ temporaryPassword: string }> {
    const user = await this.users.findById(userId);
    if (!user) throw new UserNotFoundError(userId);

    const temporaryPassword = this.generator.temporaryPassword();
    await this.users.save(
      user.with({
        passwordHash: await this.hasher.hash(temporaryPassword),
        mustChangePassword: true,
        sessionVersion: user.sessionVersion + 1,
      }),
      user.sessionVersion,
    );
    return { temporaryPassword };
  }
}
