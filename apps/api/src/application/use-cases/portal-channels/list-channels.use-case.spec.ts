import type { ChannelConnectionTesterPort } from '../../../domain';
import { ChannelType } from '../../../domain';
import { aTenant, mockTenantRepository } from '../../../testing/portal-fixtures';
import { ChannelNotConfiguredError } from '../../errors/portal.errors';
import { ListChannelsUseCase } from './list-channels.use-case';
import { SetChannelActiveUseCase } from './set-channel-active.use-case';
import { TestChannelConnectionUseCase } from './test-channel-connection.use-case';
import { InMemoryChannelConfigs } from './testing/in-memory-channel-configs';

const BASE_URL = 'https://api.example.com';
const WHATSAPP_CREDENTIALS = {
  phoneNumberId: '123',
  accessToken: 'EAAG-token-1234',
  appSecret: 's',
  verifyToken: 'vt',
};

function seeded(): InMemoryChannelConfigs {
  return new InMemoryChannelConfigs().seed('tenant_1', {
    channel: ChannelType.WHATSAPP,
    isActive: true,
    credentials: WHATSAPP_CREDENTIALS,
  });
}

describe('ListChannelsUseCase', () => {
  it('lists both channels, the unconfigured one without webhook', async () => {
    const views = await new ListChannelsUseCase(mockTenantRepository(aTenant()), seeded(), BASE_URL).execute(
      'tenant_1',
    );

    expect(views.map((view) => view.channel)).toEqual([ChannelType.WHATSAPP, ChannelType.INSTAGRAM]);
    expect(views[0]).toMatchObject({
      isConfigured: true,
      maskedSecrets: { accessToken: '••••1234', appSecret: '••••' },
    });
    expect(views[1]).toEqual({
      channel: ChannelType.INSTAGRAM,
      isConfigured: false,
      isActive: false,
      publicFields: {},
      maskedSecrets: {},
      webhook: null,
    });
  });
});

describe('SetChannelActiveUseCase', () => {
  it('turns a configured channel off', async () => {
    const configs = seeded();

    const view = await new SetChannelActiveUseCase(configs, BASE_URL).execute('tenant_1', ChannelType.WHATSAPP, false);

    expect(view.isActive).toBe(false);
    expect(configs.rows.get('tenant_1:WHATSAPP')?.isActive).toBe(false);
  });

  it('cannot turn on a channel that is not configured', async () => {
    await expect(
      new SetChannelActiveUseCase(seeded(), BASE_URL).execute('tenant_1', ChannelType.INSTAGRAM, true),
    ).rejects.toThrow(ChannelNotConfiguredError);
  });
});

describe('TestChannelConnectionUseCase', () => {
  it('tests the stored credentials with the provider', async () => {
    const tester: jest.Mocked<ChannelConnectionTesterPort> = { test: jest.fn().mockResolvedValue({ ok: true }) };

    const result = await new TestChannelConnectionUseCase(seeded(), tester).execute('tenant_1', ChannelType.WHATSAPP);

    expect(result).toEqual({ ok: true });
    expect(tester.test).toHaveBeenCalledWith(ChannelType.WHATSAPP, WHATSAPP_CREDENTIALS);
  });

  it('cannot test a channel that is not configured', async () => {
    const tester: jest.Mocked<ChannelConnectionTesterPort> = { test: jest.fn() };

    await expect(
      new TestChannelConnectionUseCase(seeded(), tester).execute('tenant_1', ChannelType.INSTAGRAM),
    ).rejects.toThrow(ChannelNotConfiguredError);
  });
});
