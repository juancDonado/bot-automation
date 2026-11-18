import { BadRequestException } from '@nestjs/common';
import type {
  CreateUserUseCase,
  ListUsersUseCase,
  ResetPasswordUseCase,
  UpdateUserUseCase,
} from '../../../application';
import { UserRole } from '../../../domain';
import { aUser, anAdmin } from '../../../testing/portal-fixtures';
import { UsersController } from './users.controller';

describe('UsersController', () => {
  const user = aUser({ passwordHash: '$argon2id$secret-hash', lastLoginAt: new Date('2026-11-13T10:00:00Z') });
  let create: { execute: jest.Mock };
  let controller: UsersController;

  beforeEach(() => {
    create = { execute: jest.fn().mockResolvedValue({ user, tenantName: 'Casa Nébula', temporaryPassword: 'Tmp' }) };
    controller = new UsersController(
      { execute: jest.fn().mockResolvedValue([{ user, tenantName: 'Casa Nébula' }]) } as unknown as ListUsersUseCase,
      create as unknown as CreateUserUseCase,
      { execute: jest.fn().mockResolvedValue({ user, tenantName: 'Casa Nébula' }) } as unknown as UpdateUserUseCase,
      { execute: jest.fn() } as unknown as ResetPasswordUseCase,
    );
  });

  it('never returns the password hash', async () => {
    const responses = [
      await controller.list({}),
      await controller.create({ email: 'ana@x.com', name: 'Ana', role: 'TENANT_OWNER', tenantId: 'tenant_1' }),
      await controller.update(anAdmin(), 'user_1', { name: 'Ana' }),
    ];

    for (const response of responses) {
      expect(JSON.stringify(response)).not.toContain('passwordHash');
      expect(JSON.stringify(response)).not.toContain('secret-hash');
    }
  });

  it('shows the user with company name and ISO dates', async () => {
    const { user: view } = await controller.update(anAdmin(), 'user_1', { name: 'Ana' });

    expect(view).toEqual({
      id: 'user_1',
      email: 'ana@casanebula.com',
      name: 'Ana Torres',
      role: UserRole.TENANT_OWNER,
      tenantId: 'tenant_1',
      tenantName: 'Casa Nébula',
      isActive: true,
      mustChangePassword: false,
      lastLoginAt: '2026-11-13T10:00:00.000Z',
    });
  });

  it('rejects an unknown role with 400', async () => {
    await expect(
      controller.create({ email: 'ana@x.com', name: 'Ana', role: 'ROOT', tenantId: 'tenant_1' }),
    ).rejects.toThrow(BadRequestException);
  });
});
