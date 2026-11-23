import type { ChannelAdapterPort, MessageRepositoryPort, TenantChannelContext } from '../../domain';
import { ChannelDeliveryError, ChannelType, Conversation, ConversationStatus } from '../../domain';
import { ChannelAdapterRegistryService } from './channel-adapter-registry.service';
import { ReplySenderService } from './reply-sender.service';

const CONTEXT = { tenantId: 'tenant_1', channel: ChannelType.WHATSAPP } as TenantChannelContext;
const CONVERSATION = Conversation.create({
  id: 'conv_1',
  tenantId: 'tenant_1',
  channel: ChannelType.WHATSAPP,
  externalConversationId: '52199',
  contact: { externalId: '52199', displayName: 'Laura' },
  status: ConversationStatus.WAITING_HUMAN,
  lastMessageAt: new Date('2026-11-21T10:00:00Z'),
});

describe('ReplySenderService', () => {
  let messages: jest.Mocked<MessageRepositoryPort>;
  let whatsapp: jest.Mocked<ChannelAdapterPort>;
  let sender: ReplySenderService;

  beforeEach(() => {
    messages = {
      save: jest.fn().mockResolvedValue(undefined),
      listByConversation: jest.fn(),
      findReplyTo: jest.fn(),
      markSent: jest.fn().mockResolvedValue(undefined),
      discard: jest.fn().mockResolvedValue(undefined),
    };
    whatsapp = {
      channel: ChannelType.WHATSAPP,
      verifyWebhookSignature: jest.fn(),
      normalizeInbound: jest.fn(),
      sendOutbound: jest.fn().mockRejectedValue(new ChannelDeliveryError('HTTP 401', false)),
    };
    sender = new ReplySenderService(new ChannelAdapterRegistryService([whatsapp]), messages);
  });

  it('drops a person’s message the channel rejected, so it never looks like it is still sending', async () => {
    await expect(
      sender.send(CONTEXT, CONVERSATION, 'Hola', undefined, { userId: 'u_ana', name: 'Ana' }),
    ).rejects.toThrow(ChannelDeliveryError);

    const [stored] = messages.save.mock.calls[0];
    expect(messages.discard).toHaveBeenCalledWith('tenant_1', stored.id);
  });

  it('keeps a bot reply the channel rejected as PENDING, for the job retry to resend', async () => {
    await expect(sender.send(CONTEXT, CONVERSATION, 'Hola', 'wamid.in1')).rejects.toThrow(ChannelDeliveryError);

    expect(messages.discard).not.toHaveBeenCalled();
  });

  it('reports a network failure of a person’s message as a channel failure, and drops it', async () => {
    whatsapp.sendOutbound.mockRejectedValue(new TypeError('fetch failed'));

    await expect(
      sender.send(CONTEXT, CONVERSATION, 'Hola', undefined, { userId: 'u_ana', name: 'Ana' }),
    ).rejects.toBeInstanceOf(ChannelDeliveryError);
    expect(messages.discard).toHaveBeenCalled();
  });

  it('asks the channel to format the bot replies, never what a person typed', async () => {
    whatsapp.sendOutbound.mockResolvedValue({ externalMessageId: 'wamid.out', sentAt: new Date() });

    await sender.send(CONTEXT, CONVERSATION, '**Hola**', 'wamid.in1');
    await sender.send(CONTEXT, CONVERSATION, '**Hola**', undefined, { userId: 'u_ana', name: 'Ana' });

    expect(whatsapp.sendOutbound.mock.calls[0]?.[0]).toMatchObject({ formatMarkdown: true });
    expect(whatsapp.sendOutbound.mock.calls[1]?.[0]).toMatchObject({ formatMarkdown: false });
  });
});
