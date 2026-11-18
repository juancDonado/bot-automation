import { aUser, mockHasher, mockUserRepository } from '../../../testing/portal-fixtures';
import { InvalidCredentialsError, WeakPasswordError } from '../../errors/portal.errors';
import { ChangePasswordUseCase } from './change-password.use-case';

describe('ChangePasswordUseCase', () => {
  let users: ReturnType<typeof mockUserRepository>;
  let useCase: ChangePasswordUseCase;

  beforeEach(() => {
    users = mockUserRepository();
    users.findById.mockResolvedValue(
      aUser({ passwordHash: 'hashed:temporary-pass', mustChangePassword: true, sessionVersion: 4 }),
    );
    useCase = new ChangePasswordUseCase(users, mockHasher());
  });

  it('stores the new hash, clears mustChangePassword and bumps the session version', async () => {
    const user = await useCase.execute('user_1', 'temporary-pass', 'a-brand-new-password');

    expect(user.passwordHash).toBe('hashed:a-brand-new-password');
    expect(user.mustChangePassword).toBe(false);
    expect(user.sessionVersion).toBe(5);
    expect(users.save).toHaveBeenCalledWith(user, 4);
  });

  it('rejects a wrong current password', async () => {
    await expect(useCase.execute('user_1', 'nope', 'a-brand-new-password')).rejects.toThrow(InvalidCredentialsError);
    expect(users.save).not.toHaveBeenCalled();
  });

  it('rejects a new password of 11 characters', async () => {
    await expect(useCase.execute('user_1', 'temporary-pass', '12345678901')).rejects.toThrow(WeakPasswordError);
  });

  it('rejects reusing the current password', async () => {
    users.findById.mockResolvedValue(aUser({ passwordHash: 'hashed:same-password-123' }));

    await expect(useCase.execute('user_1', 'same-password-123', 'same-password-123')).rejects.toThrow(
      WeakPasswordError,
    );
  });
});
