import { aTenant, aUser, anAdmin, mockTenantRepository, mockUserRepository } from '../../../testing/portal-fixtures';
import { SessionInvalidError } from '../../errors/portal.errors';
import { ResolveSessionUserUseCase } from './resolve-session-user.use-case';

describe('ResolveSessionUserUseCase', () => {
  let users: ReturnType<typeof mockUserRepository>;
  let tenants: ReturnType<typeof mockTenantRepository>;
  let useCase: ResolveSessionUserUseCase;

  beforeEach(() => {
    users = mockUserRepository();
    tenants = mockTenantRepository();
    useCase = new ResolveSessionUserUseCase(users, tenants);
  });

  it('returns the user of a valid session', async () => {
    users.findById.mockResolvedValue(aUser({ sessionVersion: 2 }));

    await expect(useCase.execute('user_1', 2)).resolves.toMatchObject({ id: 'user_1' });
  });

  it('accepts a platform admin without looking up a tenant', async () => {
    users.findById.mockResolvedValue(anAdmin());

    await expect(useCase.execute('admin_1', 0)).resolves.toMatchObject({ id: 'admin_1' });
    expect(tenants.findById).not.toHaveBeenCalled();
  });

  it('rejects a session issued before the last session version bump', async () => {
    users.findById.mockResolvedValue(aUser({ sessionVersion: 3 }));

    await expect(useCase.execute('user_1', 2)).rejects.toThrow(SessionInvalidError);
  });

  it('rejects a deleted user', async () => {
    await expect(useCase.execute('user_1', 0)).rejects.toThrow(SessionInvalidError);
  });

  it('rejects a deactivated user', async () => {
    users.findById.mockResolvedValue(aUser({ isActive: false }));

    await expect(useCase.execute('user_1', 0)).rejects.toThrow(SessionInvalidError);
  });

  it('rejects a user whose tenant was deactivated', async () => {
    users.findById.mockResolvedValue(aUser());
    tenants.findById.mockResolvedValue(aTenant({ isActive: false }));

    await expect(useCase.execute('user_1', 0)).rejects.toThrow(SessionInvalidError);
  });
});
