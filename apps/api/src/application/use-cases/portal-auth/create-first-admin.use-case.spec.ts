import type { PasswordHasherPort, UserRepositoryPort } from '../../../domain';
import { User, UserRole } from '../../../domain';
import { AdminAlreadyExistsError } from '../../errors/portal.errors';
import { CreateFirstAdminUseCase } from './create-first-admin.use-case';

describe('CreateFirstAdminUseCase', () => {
  let users: jest.Mocked<UserRepositoryPort>;
  let hasher: jest.Mocked<PasswordHasherPort>;
  let useCase: CreateFirstAdminUseCase;

  beforeEach(() => {
    users = {
      findById: jest.fn(),
      findByEmail: jest.fn(),
      list: jest.fn(),
      create: jest.fn((input) =>
        Promise.resolve(
          User.create({
            ...input,
            id: 'user_1',
            sessionVersion: 0,
            lastLoginAt: null,
            locale: null,
            createdAt: new Date(),
          }),
        ),
      ),
      save: jest.fn(),
      recordLogin: jest.fn(),
      countPlatformAdmins: jest.fn().mockResolvedValue(0),
    };
    hasher = { hash: jest.fn().mockResolvedValue('$argon2id$hashed'), verify: jest.fn() };
    useCase = new CreateFirstAdminUseCase(users, hasher);
  });

  it('creates a platform admin without tenant that does not need to change the password', async () => {
    const admin = await useCase.execute({ email: 'Admin@Local.test', name: 'Admin', password: 'a-long-password' });

    expect(users.create).toHaveBeenCalledWith({
      email: 'admin@local.test',
      name: 'Admin',
      passwordHash: '$argon2id$hashed',
      role: UserRole.PLATFORM_ADMIN,
      tenantId: null,
      isActive: true,
      mustChangePassword: false,
    });
    expect(hasher.hash).toHaveBeenCalledWith('a-long-password');
    expect(admin.role).toBe(UserRole.PLATFORM_ADMIN);
  });

  it('refuses when a platform admin already exists', async () => {
    users.countPlatformAdmins.mockResolvedValue(1);

    await expect(useCase.execute({ email: 'a@b.c', name: 'A', password: 'a-long-password' })).rejects.toThrow(
      AdminAlreadyExistsError,
    );
    expect(users.create).not.toHaveBeenCalled();
  });

  it('refuses a password shorter than 12 characters', async () => {
    await expect(useCase.execute({ email: 'a@b.c', name: 'A', password: '12345678901' })).rejects.toThrow();
    expect(users.create).not.toHaveBeenCalled();
  });
});
