import type {
  ChannelAdapterPort,
  ConversationRepositoryPort,
  MessageRepositoryPort,
  TenantChannelContext,
  TenantRepositoryPort,
} from '../../../domain';
import { ChannelType, Conversation, ConversationStatus, MessageDeliveryStatus, Tenant } from '../../../domain';
import { ConversationNotFoundError, ConversationNotWithHumanError } from '../../errors/application.error';
import { ChannelAdapterRegistryService } from '../../services/channel-adapter-registry.service';
import { ReplySenderService } from '../../services/reply-sender.service';
import { ResolveTenantContextUseCase } from '../resolve-tenant-context/resolve-tenant-context.use-case';
import { HumanAgentUseCase } from './human-agent.use-case';

const TENANT_ID = 'tenant_1';
const CONTACT = { externalId: '5215500000000', displayName: 'Jane Doe' };
const SENT_AT = new Date('2026-03-01T10:00:05Z');

const TENANT_CONTEXT: TenantChannelContext = {
  tenantId: TENANT_ID,
  channel: ChannelType.WHATSAPP,
  credentials: { appSecret: 'secret' },
  aiSystemPrompt: '',
  isActive: true,
};

function conversationIn(status: ConversationStatus, tenantId = TENANT_ID): Conversation {
  return Conversation.create({
    id: 'conv_1',
    tenantId,
    channel: ChannelType.WHATSAPP,
    externalConversationId: CONTACT.externalId,
    contact: CONTACT,
    status,
    lastMessageAt: new Date('2026-01-01T00:00:00Z'),
  });
}

describe('HumanAgentUseCase', () => {
  let conversationRepository: jest.Mocked<ConversationRepositoryPort>;
  let messageRepository: jest.Mocked<MessageRepositoryPort>;
  let whatsapp: jest.Mocked<ChannelAdapterPort>;
  let useCase: HumanAgentUseCase;

  beforeEach(() => {
    const tenantRepository: jest.Mocked<TenantRepositoryPort> = {
      findById: jest
        .fn()
        .mockResolvedValue(Tenant.create({ id: TENANT_ID, name: 'Acme', isActive: true, createdAt: SENT_AT })),
      findChannelContext: jest.fn().mockResolvedValue(TENANT_CONTEXT),
    };
    conversationRepository = {
      findById: jest.fn(),
      findByExternalId: jest.fn(),
      listByStatus: jest.fn().mockResolvedValue([]),
      assignIfUnchanged: jest.fn().mockResolvedValue(true),
      transitionIf: jest.fn().mockResolvedValue(true),
      save: jest.fn().mockResolvedValue(undefined),
    };
    messageRepository = {
      save: jest.fn().mockResolvedValue(undefined),
      listByConversation: jest.fn().mockResolvedValue([]),
      findReplyTo: jest.fn(),
      markSent: jest.fn().mockResolvedValue(undefined),
      discard: jest.fn().mockResolvedValue(undefined),
    };
    whatsapp = {
      channel: ChannelType.WHATSAPP,
      verifyWebhookSignature: jest.fn(),
      normalizeInbound: jest.fn(),
      sendOutbound: jest.fn().mockResolvedValue({ externalMessageId: 'wamid.out1', sentAt: SENT_AT }),
    };
    useCase = new HumanAgentUseCase(
      new ResolveTenantContextUseCase(tenantRepository),
      new ReplySenderService(new ChannelAdapterRegistryService([whatsapp]), messageRepository),
      conversationRepository,
      messageRepository,
    );
  });

  it('lists the tenant conversations waiting for a human', async () => {
    await useCase.listWaiting(TENANT_ID);

    expect(conversationRepository.listByStatus).toHaveBeenCalledWith(TENANT_ID, ConversationStatus.WAITING_HUMAN, 50);
  });

  it('reads the history of a conversation of the tenant', async () => {
    conversationRepository.findById.mockResolvedValue(conversationIn(ConversationStatus.OPEN));

    await useCase.history(TENANT_ID, 'conv_1');

    expect(messageRepository.listByConversation).toHaveBeenCalledWith('conv_1', 50);
  });

  it('hides conversations of another tenant', async () => {
    conversationRepository.findById.mockResolvedValue(conversationIn(ConversationStatus.WAITING_HUMAN, 'other'));

    await expect(useCase.history(TENANT_ID, 'conv_1')).rejects.toThrow(ConversationNotFoundError);
    await expect(useCase.reply(TENANT_ID, 'conv_1', 'hola')).rejects.toThrow(ConversationNotFoundError);
  });

  it('sends the agent text to the customer through the outbox (PENDING, then SENT)', async () => {
    conversationRepository.findById.mockResolvedValue(conversationIn(ConversationStatus.WAITING_HUMAN));

    const message = await useCase.reply(TENANT_ID, 'conv_1', 'Hola, soy Ana');

    expect(messageRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({
        content: { type: 'TEXT', text: 'Hola, soy Ana' },
        deliveryStatus: MessageDeliveryStatus.PENDING,
        inReplyToExternalMessageId: undefined,
      }),
    );
    expect(whatsapp.sendOutbound).toHaveBeenCalledWith(
      expect.objectContaining({ recipient: CONTACT, content: { type: 'TEXT', text: 'Hola, soy Ana' } }),
      TENANT_CONTEXT,
    );
    expect(messageRepository.markSent).toHaveBeenCalledWith(TENANT_ID, message.id, {
      externalMessageId: 'wamid.out1',
      sentAt: SENT_AT,
    });
    expect(message).toMatchObject({
      externalMessageId: 'wamid.out1',
      timestamp: SENT_AT,
      deliveryStatus: MessageDeliveryStatus.SENT,
    });
  });

  it('refuses to reply or release when no human owns the conversation', async () => {
    conversationRepository.findById.mockResolvedValue(conversationIn(ConversationStatus.OPEN));

    await expect(useCase.reply(TENANT_ID, 'conv_1', 'hola')).rejects.toThrow(ConversationNotWithHumanError);
    await expect(useCase.release(TENANT_ID, 'conv_1')).rejects.toThrow(ConversationNotWithHumanError);
    expect(whatsapp.sendOutbound).not.toHaveBeenCalled();
    expect(conversationRepository.transitionIf).not.toHaveBeenCalled();
  });

  it('gives the conversation back to the bot (WAITING_HUMAN -> OPEN)', async () => {
    conversationRepository.findById.mockResolvedValue(
      conversationIn(ConversationStatus.WAITING_HUMAN).assignTo('u_ana', SENT_AT),
    );

    const released = await useCase.release(TENANT_ID, 'conv_1');

    expect(released.status).toBe(ConversationStatus.OPEN);
    expect(released.assignedUserId).toBeNull();
    expect(conversationRepository.transitionIf).toHaveBeenCalledWith(released, ConversationStatus.WAITING_HUMAN);
    expect(conversationRepository.save).not.toHaveBeenCalled();
  });
});
