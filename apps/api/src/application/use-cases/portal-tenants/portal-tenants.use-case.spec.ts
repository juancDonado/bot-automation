import type { TenantAdminRecord, TenantAdminRepositoryPort } from '../../../domain';
import { ChannelType, DomainError, SubscriptionStatus, UserRole } from '../../../domain';
import { aUser, anAdmin } from '../../../testing/portal-fixtures';
import { TenantNotFoundError } from '../../errors/application.error';
import { SubscriptionSummarizer } from '../subscriptions/subscription-summarizer';
import { CreateTenantUseCase } from './create-tenant.use-case';
import { GetTenantUseCase } from './get-tenant.use-case';
import { ListTenantsUseCase } from './list-tenants.use-case';
import { UpdateTenantUseCase } from './update-tenant.use-case';

const NOW = new Date('2026-12-27T12:00:00Z');
const summarizer = new SubscriptionSummarizer(10, () => NOW);

const DETAILS: TenantAdminRecord = {
  id: 'tenant_1',
  name: 'Casa Nébula',
  isActive: true,
  aiSystemPrompt: 'Sos el asistente de Casa Nébula.',
  handoffWebhookUrl: 'https://n8n.example.com/hook',
  handoffWebhookSecretMasked: '••••cret',
  channels: [ChannelType.WHATSAPP],
  subscription: null,
};

function mockRepo(details: TenantAdminRecord | null = DETAILS): jest.Mocked<TenantAdminRepositoryPort> {
  return {
    list: jest.fn().mockResolvedValue([]),
    findDetails: jest.fn().mockResolvedValue(details),
    create: jest.fn().mockResolvedValue({ id: 'tenant_new' }),
    update: jest.fn().mockResolvedValue(undefined),
  };
}

describe('GetTenantUseCase', () => {
  it('gives the platform admin the full view, prompt included', async () => {
    const view = await new GetTenantUseCase(mockRepo(), summarizer).execute(anAdmin(), 'tenant_1');

    expect(view).toEqual(DETAILS);
  });

  it('gives an owner no prompt and no webhook', async () => {
    const view = await new GetTenantUseCase(mockRepo(), summarizer).execute(
      aUser({ role: UserRole.TENANT_OWNER }),
      'tenant_1',
    );

    expect(view).toEqual({
      id: 'tenant_1',
      name: 'Casa Nébula',
      isActive: true,
      channels: [ChannelType.WHATSAPP],
      subscription: null,
    });
    expect(Object.keys(view)).not.toContain('aiSystemPrompt');
    expect(Object.keys(view)).not.toContain('handoffWebhookUrl');
    expect(Object.keys(view)).not.toContain('handoffWebhookSecretMasked');
  });

  it('gives an owner the subscription status computed for today', async () => {
    const repo = mockRepo({
      ...DETAILS,
      subscription: { planName: 'Pro', expiresAt: new Date('2026-12-31T00:00:00Z') },
    });

    const view = await new GetTenantUseCase(repo, summarizer).execute(
      aUser({ role: UserRole.TENANT_OWNER }),
      'tenant_1',
    );

    expect(view.subscription).toEqual({
      planName: 'Pro',
      expiresAt: '2026-12-31T00:00:00.000Z',
      status: SubscriptionStatus.EXPIRING,
      suspendsAt: '2027-01-10T00:00:00.000Z',
    });
  });

  it('gives an agent no subscription', async () => {
    const view = await new GetTenantUseCase(
      mockRepo({ ...DETAILS, subscription: { planName: 'Pro', expiresAt: new Date('2026-12-31T00:00:00Z') } }),
      summarizer,
    ).execute(aUser({ role: UserRole.TENANT_AGENT }), 'tenant_1');

    expect(view.subscription).toBeNull();
  });

  it('fails with TenantNotFoundError for an unknown company', async () => {
    await expect(new GetTenantUseCase(mockRepo(null), summarizer).execute(anAdmin(), 'nope')).rejects.toThrow(
      TenantNotFoundError,
    );
  });
});

describe('UpdateTenantUseCase', () => {
  it('does not send an empty webhook secret to the repository (keeps the stored one)', async () => {
    const repo = mockRepo();

    await new UpdateTenantUseCase(repo, summarizer).execute('tenant_1', { handoffWebhookSecret: '', isActive: false });

    expect(repo.update).toHaveBeenCalledWith('tenant_1', { isActive: false });
  });

  it('rejects an empty name', async () => {
    await expect(new UpdateTenantUseCase(mockRepo(), summarizer).execute('tenant_1', { name: '  ' })).rejects.toThrow(
      DomainError,
    );
  });

  it('rejects a prompt over 20000 characters', async () => {
    await expect(
      new UpdateTenantUseCase(mockRepo(), summarizer).execute('tenant_1', { aiSystemPrompt: 'x'.repeat(20_001) }),
    ).rejects.toThrow(DomainError);
  });

  it('returns the updated admin view', async () => {
    await expect(
      new UpdateTenantUseCase(mockRepo(), summarizer).execute('tenant_1', { name: ' Nébula ' }),
    ).resolves.toEqual(DETAILS);
  });

  it('fails with TenantNotFoundError for an unknown company', async () => {
    await expect(
      new UpdateTenantUseCase(mockRepo(null), summarizer).execute('nope', { isActive: true }),
    ).rejects.toThrow(TenantNotFoundError);
  });
});

describe('CreateTenantUseCase', () => {
  it('creates the company with a trimmed name and returns its admin view', async () => {
    const repo = mockRepo();

    await new CreateTenantUseCase(repo, summarizer).execute({ name: '  Empresa prueba  ' });

    expect(repo.create).toHaveBeenCalledWith({ name: 'Empresa prueba' });
    expect(repo.findDetails).toHaveBeenCalledWith('tenant_new');
  });

  it('rejects an empty name', async () => {
    await expect(new CreateTenantUseCase(mockRepo(), summarizer).execute({ name: '' })).rejects.toThrow(DomainError);
  });
});

describe('ListTenantsUseCase', () => {
  it('counts conversations of the last 30 days', async () => {
    const repo = mockRepo();
    const now = new Date('2026-11-14T12:00:00Z');

    await new ListTenantsUseCase(repo, summarizer, () => now).execute();

    expect(repo.list).toHaveBeenCalledWith(new Date('2026-10-15T12:00:00Z'));
  });
});
