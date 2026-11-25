import { aUser, mockUserRepository } from '../../../testing/portal-fixtures';
import { SessionInvalidError } from '../../errors/portal.errors';
import { SetUserAvailabilityUseCase } from './set-user-availability.use-case';

describe('SetUserAvailabilityUseCase', () => {
  let users: ReturnType<typeof mockUserRepository>;
  let useCase: SetUserAvailabilityUseCase;

  beforeEach(() => {
    users = mockUserRepository();
    users.findById.mockResolvedValue(aUser({ sessionVersion: 3 }));
    useCase = new SetUserAvailabilityUseCase(users);
  });

  it('marks the user available for conversations without ending the open sessions', async () => {
    const user = await useCase.execute('user_1', true);

    expect(user.isAvailable).toBe(true);
    expect(user.sessionVersion).toBe(3);
    expect(users.save).toHaveBeenCalledWith(user, 3);
  });

  it('a new user is not available until they say so', () => {
    expect(aUser().isAvailable).toBe(false);
  });

  it('rejects a user that no longer exists', async () => {
    users.findById.mockResolvedValue(null);

    await expect(useCase.execute('gone', true)).rejects.toThrow(SessionInvalidError);
  });
});
