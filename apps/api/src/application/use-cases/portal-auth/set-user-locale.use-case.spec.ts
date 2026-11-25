import { aUser, mockUserRepository } from '../../../testing/portal-fixtures';
import { SessionInvalidError } from '../../errors/portal.errors';
import { SetUserLocaleUseCase } from './set-user-locale.use-case';

describe('SetUserLocaleUseCase', () => {
  let users: ReturnType<typeof mockUserRepository>;
  let useCase: SetUserLocaleUseCase;

  beforeEach(() => {
    users = mockUserRepository();
    users.findById.mockResolvedValue(aUser({ sessionVersion: 3 }));
    useCase = new SetUserLocaleUseCase(users);
  });

  it('saves the language without ending the open sessions', async () => {
    const user = await useCase.execute('user_1', 'en');

    expect(user.locale).toBe('en');
    expect(user.sessionVersion).toBe(3);
    expect(users.save).toHaveBeenCalledWith(user, 3);
  });

  it('goes back to following the browser with null', async () => {
    users.findById.mockResolvedValue(aUser({ locale: 'en' }));

    expect((await useCase.execute('user_1', null)).locale).toBeNull();
  });

  it('rejects a user that no longer exists', async () => {
    users.findById.mockResolvedValue(null);

    await expect(useCase.execute('gone', 'es')).rejects.toThrow(SessionInvalidError);
  });
});
