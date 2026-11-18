import { aTenant, aUser, mockHasher, mockTenantRepository, mockUserRepository } from '../../../testing/portal-fixtures';
import { InvalidCredentialsError } from '../../errors/portal.errors';
import { LoginUseCase } from './login.use-case';

describe('LoginUseCase', () => {
  const NOW = new Date('2026-11-13T10:00:00Z');
  let users: ReturnType<typeof mockUserRepository>;
  let hasher: ReturnType<typeof mockHasher>;
  let tenants: ReturnType<typeof mockTenantRepository>;
  let useCase: LoginUseCase;

  beforeEach(() => {
    users = mockUserRepository();
    hasher = mockHasher();
    tenants = mockTenantRepository();
    useCase = new LoginUseCase(users, hasher, tenants, () => NOW);
  });

  it('returns the user and records the login time', async () => {
    users.findByEmail.mockResolvedValue(aUser({ passwordHash: 'hashed:correct-horse' }));

    const user = await useCase.execute('ana@casanebula.com', 'correct-horse');

    expect(user.id).toBe('user_1');
    // Only the login time: never rewrites the row, so it cannot undo an admin's concurrent change.
    expect(users.recordLogin).toHaveBeenCalledWith('user_1', NOW);
    expect(users.save).not.toHaveBeenCalled();
  });

  it('finds the user with a normalized email', async () => {
    users.findByEmail.mockResolvedValue(aUser({ passwordHash: 'hashed:correct-horse' }));

    await useCase.execute('  ANA@CasaNebula.com ', 'correct-horse');

    expect(users.findByEmail).toHaveBeenCalledWith('ana@casanebula.com');
  });

  it('rejects a wrong password', async () => {
    users.findByEmail.mockResolvedValue(aUser({ passwordHash: 'hashed:correct-horse' }));

    await expect(useCase.execute('ana@casanebula.com', 'wrong')).rejects.toThrow(InvalidCredentialsError);
    expect(users.save).not.toHaveBeenCalled();
  });

  it('rejects an inactive user with the same error', async () => {
    users.findByEmail.mockResolvedValue(aUser({ passwordHash: 'hashed:correct-horse', isActive: false }));

    await expect(useCase.execute('ana@casanebula.com', 'correct-horse')).rejects.toThrow(InvalidCredentialsError);
  });

  it('rejects a user of an inactive tenant with the same error', async () => {
    users.findByEmail.mockResolvedValue(aUser({ passwordHash: 'hashed:correct-horse' }));
    tenants.findById.mockResolvedValue(aTenant({ isActive: false }));

    await expect(useCase.execute('ana@casanebula.com', 'correct-horse')).rejects.toThrow(InvalidCredentialsError);
  });

  it('rejects an unknown email with the same error and still runs a password check', async () => {
    await expect(useCase.execute('nobody@x.com', 'whatever')).rejects.toThrow(InvalidCredentialsError);
    expect(hasher.verify).toHaveBeenCalled();
  });
});
