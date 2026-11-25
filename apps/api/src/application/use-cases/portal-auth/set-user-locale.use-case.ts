import { Inject, Injectable } from '@nestjs/common';
import type { PortalLocale, User, UserRepositoryPort } from '../../../domain';
import { SessionInvalidError } from '../../errors/portal.errors';
import { USER_REPOSITORY_PORT } from '../../ports/injection-tokens';

/** The portal language a user picks (null = follow the browser); the same on every device. */
@Injectable()
export class SetUserLocaleUseCase {
  constructor(@Inject(USER_REPOSITORY_PORT) private readonly users: UserRepositoryPort) {}

  /** A preference, not a security change: the session version stays, so no session ends. */
  async execute(userId: string, locale: PortalLocale | null): Promise<User> {
    const user = await this.users.findById(userId);
    if (!user) {
      throw new SessionInvalidError();
    }
    const updated = user.with({ locale });
    await this.users.save(updated, user.sessionVersion);
    return updated;
  }
}
