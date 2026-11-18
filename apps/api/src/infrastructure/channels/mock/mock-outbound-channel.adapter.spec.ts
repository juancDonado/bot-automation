import { Logger } from '@nestjs/common';
import type { ChannelAdapterPort, OutboundMessage, TenantChannelContext } from '../../../domain';
import { ChannelType } from '../../../domain';
import { MockOutboundChannelAdapter } from './mock-outbound-channel.adapter';

const CONTEXT: TenantChannelContext = {
  tenantId: 'tenant_1',
  channel: ChannelType.WHATSAPP,
  credentials: { appSecret: 'secret' },
  aiSystemPrompt: '',
  isActive: true,
};

const OUTBOUND: OutboundMessage = {
  tenantId: 'tenant_1',
  channel: ChannelType.WHATSAPP,
  externalConversationId: '5215500000000',
  recipient: { externalId: '5215500000000' },
  content: { type: 'TEXT', text: 'Hola' },
};

describe('MockOutboundChannelAdapter', () => {
  let inner: jest.Mocked<ChannelAdapterPort>;
  let adapter: MockOutboundChannelAdapter;

  beforeAll(() => {
    Logger.overrideLogger(false);
  });
  afterAll(() => {
    Logger.overrideLogger(['log', 'error', 'warn', 'debug', 'verbose', 'fatal']);
  });

  beforeEach(() => {
    inner = {
      channel: ChannelType.WHATSAPP,
      verifyWebhookSignature: jest.fn().mockReturnValue(true),
      normalizeInbound: jest.fn().mockResolvedValue([]),
      sendOutbound: jest.fn(),
    };
    adapter = new MockOutboundChannelAdapter(inner);
  });

  it('keeps the real channel identity, signature check and normalization', async () => {
    expect(adapter.channel).toBe(ChannelType.WHATSAPP);
    expect(adapter.verifyWebhookSignature('body', 'sha256=x', CONTEXT)).toBe(true);
    await adapter.normalizeInbound({ entry: [] }, CONTEXT);

    expect(inner.verifyWebhookSignature).toHaveBeenCalledWith('body', 'sha256=x', CONTEXT);
    expect(inner.normalizeInbound).toHaveBeenCalledWith({ entry: [] }, CONTEXT);
  });

  it('fakes the send without calling the real channel', async () => {
    const result = await adapter.sendOutbound(OUTBOUND, CONTEXT);

    expect(inner.sendOutbound).not.toHaveBeenCalled();
    expect(result.externalMessageId).toMatch(/^mock\./);
    expect(result.sentAt).toBeInstanceOf(Date);
  });

  it('returns a different id per send (messages are unique per tenant + external id)', async () => {
    const first = await adapter.sendOutbound(OUTBOUND, CONTEXT);
    const second = await adapter.sendOutbound(OUTBOUND, CONTEXT);

    expect(first.externalMessageId).not.toBe(second.externalMessageId);
  });
});
