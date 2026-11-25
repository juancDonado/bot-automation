import type { CredentialGeneratorPort, NewUser } from '../../../domain';
import { DomainError, User, UserRole } from '../../../domain';
import {
  aTenant,
  aUser,
  anAdmin,
  mockHasher,
  mockTenantRepository,
  mockUserRepository,
} from '../../../testing/portal-fixtures';
import { TenantNotFoundError } from '../../errors/application.error';
import { EmailAlreadyInUseError, UserNotFoundError } from '../../errors/portal.errors';
import { CreateUserUseCase } from './create-user.use-case';
import { ListUsersUseCase } from './list-users.use-case';
import { ResetPasswordUseCase } from './reset-password.use-case';
import { UpdateUserUseCase } from './update-user.use-case';

function generator(): jest.Mocked<CredentialGeneratorPort> {
  return { temporaryPassword: jest.fn().mockReturnValue('Tmp0123456789abc'), verifyToken: jest.fn() };
}

function persisted(user: NewUser): Promise<User> {
  return Promise.resolve(
    User.create({ ...user, id: 'user_new', sessionVersion: 0, lastLoginAt: null, locale: null, createdAt: new Date() }),
  );
}

describe('CreateUserUseCase', () => {
  it('returns a temporary password and stores only its hash, with a normalized email', async () => {
    const users = mockUserRepository();
    users.create.mockImplementation(persisted);

    const result = await new CreateUserUseCase(users, mockHasher(), generator(), mockTenantRepository()).execute({
      email: ' Ana@X.com ',
      name: 'Ana',
      role: UserRole.TENANT_OWNER,
      tenantId: 'tenant_1',
    });

    expect(result.temporaryPassword).toBe('Tmp0123456789abc');
    expect(result.tenantName).toBe('Casa Nébula');
    expect(users.create).toHaveBeenCalledWith({
      email: 'ana@x.com',
      name: 'Ana',
      passwordHash: 'hashed:Tmp0123456789abc',
      role: UserRole.TENANT_OWNER,
      tenantId: 'tenant_1',
      isActive: true,
      mustChangePassword: true,
    });
  });

  it('propagates an email already in use', async () => {
    const users = mockUserRepository();
    users.create.mockRejectedValue(new EmailAlreadyInUseError('ana@x.com'));

    await expect(
      new CreateUserUseCase(users, mockHasher(), generator(), mockTenantRepository()).execute({
        email: 'ana@x.com',
        name: 'Ana',
        role: UserRole.TENANT_AGENT,
        tenantId: 'tenant_1',
      }),
    ).rejects.toThrow(EmailAlreadyInUseError);
  });

  it('rejects an owner without a company', async () => {
    await expect(
      new CreateUserUseCase(mockUserRepository(), mockHasher(), generator(), mockTenantRepository()).execute({
        email: 'ana@x.com',
        name: 'Ana',
        role: UserRole.TENANT_OWNER,
        tenantId: null,
      }),
    ).rejects.toThrow(DomainError);
  });

  it('rejects an unknown company', async () => {
    await expect(
      new CreateUserUseCase(mockUserRepository(), mockHasher(), generator(), mockTenantRepository(null)).execute({
        email: 'ana@x.com',
        name: 'Ana',
        role: UserRole.TENANT_OWNER,
        tenantId: 'nope',
      }),
    ).rejects.toThrow(TenantNotFoundError);
  });
});

describe('UpdateUserUseCase', () => {
  it('deactivating a user ends their sessions', async () => {
    const users = mockUserRepository();
    users.findById.mockResolvedValue(aUser({ sessionVersion: 3 }));

    const result = await new UpdateUserUseCase(users, mockTenantRepository()).execute(anAdmin(), 'user_1', {
      isActive: false,
    });

    expect(result.user.isActive).toBe(false);
    expect(result.user.sessionVersion).toBe(4);
    expect(users.save).toHaveBeenCalledWith(result.user, 3);
  });

  it('renaming a user keeps their sessions', async () => {
    const users = mockUserRepository();
    users.findById.mockResolvedValue(aUser({ sessionVersion: 3 }));

    const result = await new UpdateUserUseCase(users, mockTenantRepository()).execute(anAdmin(), 'user_1', {
      name: 'Ana María',
    });

    expect(result.user.sessionVersion).toBe(3);
  });

  it('changing the role ends their sessions', async () => {
    const users = mockUserRepository();
    users.findById.mockResolvedValue(aUser({ sessionVersion: 0 }));

    const result = await new UpdateUserUseCase(users, mockTenantRepository()).execute(anAdmin(), 'user_1', {
      role: UserRole.TENANT_AGENT,
    });

    expect(result.user.sessionVersion).toBe(1);
  });

  it('the admin cannot deactivate themself', async () => {
    const users = mockUserRepository();
    users.findById.mockResolvedValue(anAdmin());

    await expect(
      new UpdateUserUseCase(users, mockTenantRepository()).execute(anAdmin(), 'admin_1', { isActive: false }),
    ).rejects.toThrow(DomainError);
  });

  it('the admin cannot drop their own admin role', async () => {
    const users = mockUserRepository();
    users.findById.mockResolvedValue(anAdmin());

    await expect(
      new UpdateUserUseCase(users, mockTenantRepository(aTenant())).execute(anAdmin(), 'admin_1', {
        role: UserRole.TENANT_OWNER,
        tenantId: 'tenant_1',
      }),
    ).rejects.toThrow(DomainError);
  });

  it('fails with UserNotFoundError for an unknown user', async () => {
    await expect(
      new UpdateUserUseCase(mockUserRepository(), mockTenantRepository()).execute(anAdmin(), 'nope', { name: 'x' }),
    ).rejects.toThrow(UserNotFoundError);
  });
});

describe('ResetPasswordUseCase', () => {
  it('sets a new temporary password that must be changed and ends every session', async () => {
    const users = mockUserRepository();
    users.findById.mockResolvedValue(aUser({ sessionVersion: 2, mustChangePassword: false }));

    const result = await new ResetPasswordUseCase(users, mockHasher(), generator()).execute('user_1');

    expect(result).toEqual({ temporaryPassword: 'Tmp0123456789abc' });
    const saved = users.save.mock.calls[0][0];
    expect(saved.passwordHash).toBe('hashed:Tmp0123456789abc');
    expect(saved.mustChangePassword).toBe(true);
    expect(saved.sessionVersion).toBe(3);
    expect(users.save.mock.calls[0][1]).toBe(2);
  });
});

describe('ListUsersUseCase', () => {
  it('lists the users with the name of their company', async () => {
    const users = mockUserRepository();
    users.list.mockResolvedValue([aUser(), anAdmin()]);

    const result = await new ListUsersUseCase(users, mockTenantRepository()).execute({ tenantId: 'tenant_1' });

    expect(users.list).toHaveBeenCalledWith({ tenantId: 'tenant_1' });
    expect(result.map((item) => item.tenantName)).toEqual(['Casa Nébula', null]);
  });
});
