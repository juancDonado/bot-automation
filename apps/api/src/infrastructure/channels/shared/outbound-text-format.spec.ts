import { ChannelType, type OutboundMessage, type TenantChannelContext } from '../../../domain';
import { InstagramChannelAdapter } from '../instagram/instagram-channel.adapter';
import { WhatsAppChannelAdapter } from '../whatsapp/whatsapp-channel.adapter';

const message = (channel: ChannelType): OutboundMessage => ({
  tenantId: 'tenant_1',
  channel,
  externalConversationId: 'conv_1',
  recipient: { externalId: '573000000000' },
  content: { type: 'TEXT', text: 'Tu pedido **ORD-1001** llega ~~mañana~~ hoy' },
  formatMarkdown: true,
});
const context = (channel: ChannelType): TenantChannelContext => ({
  tenantId: 'tenant_1',
  channel,
  credentials: { accessToken: 'token', phoneNumberId: 'phone_1' },
  aiSystemPrompt: '',
  isActive: true,
});

describe('outbound text format', () => {
  let fetchMock: jest.SpyInstance;

  beforeEach(() => {
    fetchMock = jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(
        new Response(JSON.stringify({ messages: [{ id: 'wamid.1' }], message_id: 'mid.1' }), { status: 200 }),
      );
  });
  afterEach(() => fetchMock.mockRestore());

  const sentBody = () => JSON.parse((fetchMock.mock.calls[0] as [string, { body: string }])[1].body) as unknown;

  it('sends Markdown from the bot in WhatsApp format', async () => {
    await new WhatsAppChannelAdapter().sendOutbound(message(ChannelType.WHATSAPP), context(ChannelType.WHATSAPP));

    expect(sentBody()).toMatchObject({ type: 'text', text: { body: 'Tu pedido *ORD-1001* llega ~mañana~ hoy' } });
  });

  it('sends what a person typed exactly as typed', async () => {
    await new WhatsAppChannelAdapter().sendOutbound(
      { ...message(ChannelType.WHATSAPP), formatMarkdown: false },
      context(ChannelType.WHATSAPP),
    );

    expect(sentBody()).toMatchObject({ text: { body: 'Tu pedido **ORD-1001** llega ~~mañana~~ hoy' } });
  });

  it('sends plain text to Instagram, which shows no formatting', async () => {
    await new InstagramChannelAdapter().sendOutbound(message(ChannelType.INSTAGRAM), context(ChannelType.INSTAGRAM));

    expect(sentBody()).toMatchObject({ message: { text: 'Tu pedido ORD-1001 llega mañana hoy' } });
  });

  it('calls a Graph API version Meta still supports', async () => {
    await new WhatsAppChannelAdapter().sendOutbound(message(ChannelType.WHATSAPP), context(ChannelType.WHATSAPP));

    expect((fetchMock.mock.calls[0] as [string])[0]).toBe('https://graph.facebook.com/v25.0/phone_1/messages');
  });
});
