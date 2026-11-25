import type { CredentialGeneratorPort } from '../../../domain';
import { ChannelType, DomainError } from '../../../domain';
import { aTenant, mockTenantRepository } from '../../../testing/portal-fixtures';
import { TenantNotFoundError } from '../../errors/application.error';
import { SaveChannelUseCase } from './save-channel.use-case';
import { InMemoryChannelConfigs } from './testing/in-memory-channel-configs';

const BASE_URL = 'https://api.example.com';
const TOKEN = 'EAAG-super-secret-token-9876';

function generator(): jest.Mocked<CredentialGeneratorPort> {
  return { temporaryPassword: jest.fn(), verifyToken: jest.fn().mockReturnValue('generated-verify-token') };
}

describe('SaveChannelUseCase', () => {
  let configs: InMemoryChannelConfigs;
  let useCase: SaveChannelUseCase;

  beforeEach(() => {
    configs = new InMemoryChannelConfigs();
    useCase = new SaveChannelUseCase(mockTenantRepository(aTenant({ id: 'tenant_1' })), configs, generator(), BASE_URL);
  });

  it('requires every field when the channel is new', async () => {
    await expect(
      useCase.execute('tenant_1', ChannelType.WHATSAPP, {
        publicFields: { phoneNumberId: '123' },
        secrets: { accessToken: TOKEN },
      }),
    ).rejects.toThrow(DomainError);
  });

  it('generates the verify token of a new channel and shows the webhook to paste in Meta', async () => {
    const view = await useCase.execute('tenant_1', ChannelType.WHATSAPP, {
      publicFields: { phoneNumberId: '123', businessAccountId: 'waba_1' },
      secrets: { accessToken: TOKEN, appSecret: 'app-secret-abcd' },
    });

    expect(configs.rows.get('tenant_1:WHATSAPP')?.credentials).toEqual({
      phoneNumberId: '123',
      businessAccountId: 'waba_1',
      accessToken: TOKEN,
      appSecret: 'app-secret-abcd',
      verifyToken: 'generated-verify-token',
    });
    expect(view).toMatchObject({
      channel: ChannelType.WHATSAPP,
      isConfigured: true,
      isActive: true,
      publicFields: { phoneNumberId: '123', businessAccountId: 'waba_1' },
      webhook: { callbackUrl: `${BASE_URL}/webhooks/whatsapp/tenant_1`, verifyToken: 'generated-verify-token' },
    });
  });

  it('keeps a secret left empty and the verify token when updating', async () => {
    configs.seed('tenant_1', {
      channel: ChannelType.WHATSAPP,
      isActive: false,
      credentials: {
        phoneNumberId: '123',
        businessAccountId: 'waba_1',
        accessToken: TOKEN,
        appSecret: 'app-secret-abcd',
        verifyToken: 'vt',
      },
    });

    const view = await useCase.execute('tenant_1', ChannelType.WHATSAPP, {
      publicFields: { phoneNumberId: '456' },
      secrets: { accessToken: '' },
    });

    expect(configs.rows.get('tenant_1:WHATSAPP')?.credentials).toEqual({
      phoneNumberId: '456',
      businessAccountId: 'waba_1',
      accessToken: TOKEN,
      appSecret: 'app-secret-abcd',
      verifyToken: 'vt',
    });
    expect(view.isActive).toBe(false);
  });

  it('asks a channel saved before templates existed for its business account id', async () => {
    configs.seed('tenant_1', {
      channel: ChannelType.WHATSAPP,
      isActive: true,
      credentials: { phoneNumberId: '123', accessToken: TOKEN, appSecret: 'app-secret-abcd', verifyToken: 'vt' },
    });

    await expect(
      useCase.execute('tenant_1', ChannelType.WHATSAPP, { publicFields: { phoneNumberId: '123' }, secrets: {} }),
    ).rejects.toMatchObject({ code: 'CHANNEL_CREDENTIALS_MISSING', params: { fields: 'businessAccountId' } });
  });

  it('never returns a secret in clear, only masked', async () => {
    const view = await useCase.execute('tenant_1', ChannelType.WHATSAPP, {
      publicFields: { phoneNumberId: '123', businessAccountId: 'waba_1' },
      secrets: { accessToken: TOKEN, appSecret: 'app-secret-abcd' },
    });

    expect(view.maskedSecrets).toEqual({ accessToken: '••••9876', appSecret: '••••abcd' });
    expect(JSON.stringify(view)).not.toContain(TOKEN);
    expect(JSON.stringify(view)).not.toContain('app-secret-abcd');
  });

  it('rejects a field the channel does not have', async () => {
    await expect(
      useCase.execute('tenant_1', ChannelType.INSTAGRAM, {
        publicFields: { verifyToken: 'chosen-by-hand' },
        secrets: { accessToken: TOKEN, appSecret: 'app-secret-abcd' },
      }),
    ).rejects.toThrow(DomainError);
  });

  it('rejects emptying a public field', async () => {
    configs.seed('tenant_1', {
      channel: ChannelType.WHATSAPP,
      isActive: true,
      credentials: { phoneNumberId: '123', accessToken: TOKEN, appSecret: 'app-secret-abcd', verifyToken: 'vt' },
    });

    await expect(
      useCase.execute('tenant_1', ChannelType.WHATSAPP, { publicFields: { phoneNumberId: ' ' }, secrets: {} }),
    ).rejects.toThrow(DomainError);
  });

  it('fails with TenantNotFoundError for an unknown company', async () => {
    useCase = new SaveChannelUseCase(mockTenantRepository(null), configs, generator(), BASE_URL);

    await expect(
      useCase.execute('nope', ChannelType.INSTAGRAM, {
        publicFields: {},
        secrets: { accessToken: TOKEN, appSecret: 'app-secret-abcd' },
      }),
    ).rejects.toThrow(TenantNotFoundError);
  });
});
