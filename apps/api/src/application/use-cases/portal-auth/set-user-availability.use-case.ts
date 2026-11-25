import { Inject, Injectable } from '@nestjs/common';
import type { User, UserRepositoryPort } from '../../../domain';
import { SessionInvalidError } from '../../errors/portal.errors';
import { USER_REPOSITORY_PORT } from '../../ports/injection-tokens';

/** A member says they are on shift (or not): only available members get conversations automatically. */
@Injectable()
export class SetUserAvailabilityUseCase {
  constructor(@Inject(USER_REPOSITORY_PORT) private readonly users: UserRepositoryPort) {}

  /** A preference, not a security change: the session version stays, so no session ends. */
  async execute(userId: string, isAvailable: boolean): Promise<User> {
    const user = await this.users.findById(userId);
    if (!user) {
      throw new SessionInvalidError();
    }
    const updated = user.with({ isAvailable });
    await this.users.save(updated, user.sessionVersion);
    return updated;
  }
}
