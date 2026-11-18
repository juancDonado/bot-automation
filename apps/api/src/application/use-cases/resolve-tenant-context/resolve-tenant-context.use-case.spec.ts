import type { TenantChannelContext, TenantRepositoryPort } from '../../../domain';
import { ChannelType, Tenant } from '../../../domain';
import {
  TenantChannelInactiveError,
  TenantChannelNotConfiguredError,
  TenantInactiveError,
  TenantNotFoundError,
} from '../../errors/application.error';
import { ResolveTenantContextUseCase } from './resolve-tenant-context.use-case';

const TENANT_ID = 'tenant_1';

function tenant(isActive = true): Tenant {
  return Tenant.create({ id: TENANT_ID, name: 'Acme', isActive, createdAt: new Date('2026-01-01T00:00:00Z') });
}

function channelContext(isActive = true): TenantChannelContext {
  return {
    tenantId: TENANT_ID,
    channel: ChannelType.WHATSAPP,
    credentials: { appSecret: 'secret' },
    aiSystemPrompt: 'You are Acme support.',
    isActive,
  };
}

describe('ResolveTenantContextUseCase', () => {
  let repository: jest.Mocked<TenantRepositoryPort>;
  let useCase: ResolveTenantContextUseCase;

  beforeEach(() => {
    repository = { findById: jest.fn(), findChannelContext: jest.fn() };
    useCase = new ResolveTenantContextUseCase(repository);
  });

  it('returns the channel context of an active tenant with an active channel', async () => {
    const context = channelContext();
    repository.findById.mockResolvedValue(tenant());
    repository.findChannelContext.mockResolvedValue(context);

    await expect(useCase.execute(TENANT_ID, ChannelType.WHATSAPP)).resolves.toBe(context);
    expect(repository.findChannelContext).toHaveBeenCalledWith(TENANT_ID, ChannelType.WHATSAPP);
  });

  it('throws TenantNotFoundError when the tenant does not exist', async () => {
    repository.findById.mockResolvedValue(null);

    await expect(useCase.execute(TENANT_ID, ChannelType.WHATSAPP)).rejects.toThrow(TenantNotFoundError);
    expect(repository.findChannelContext).not.toHaveBeenCalled();
  });

  it('throws TenantInactiveError when the tenant is inactive', async () => {
    repository.findById.mockResolvedValue(tenant(false));

    await expect(useCase.execute(TENANT_ID, ChannelType.WHATSAPP)).rejects.toThrow(TenantInactiveError);
    expect(repository.findChannelContext).not.toHaveBeenCalled();
  });

  it('throws TenantChannelNotConfiguredError when the channel has no configuration', async () => {
    repository.findById.mockResolvedValue(tenant());
    repository.findChannelContext.mockResolvedValue(null);

    await expect(useCase.execute(TENANT_ID, ChannelType.INSTAGRAM)).rejects.toThrow(TenantChannelNotConfiguredError);
  });

  it('throws TenantChannelInactiveError when the channel is disabled for the tenant', async () => {
    repository.findById.mockResolvedValue(tenant());
    repository.findChannelContext.mockResolvedValue(channelContext(false));

    await expect(useCase.execute(TENANT_ID, ChannelType.WHATSAPP)).rejects.toThrow(TenantChannelInactiveError);
  });
});
