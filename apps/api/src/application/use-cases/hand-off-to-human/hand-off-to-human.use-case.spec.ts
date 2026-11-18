import type {
  ConversationHandoffRepositoryPort,
  ConversationRepositoryPort,
  HandoffNotifierPort,
} from '../../../domain';
import { ChannelType, Conversation, ConversationStatus } from '../../../domain';
import { HandOffToHumanUseCase } from './hand-off-to-human.use-case';

const CONTACT = { externalId: '5215500000000', displayName: 'Jane Doe' };

function conversationIn(status: ConversationStatus): Conversation {
  return Conversation.create({
    id: 'conv_1',
    tenantId: 'tenant_1',
    channel: ChannelType.WHATSAPP,
    externalConversationId: CONTACT.externalId,
    contact: CONTACT,
    status,
    lastMessageAt: new Date('2026-01-01T00:00:00Z'),
  });
}

describe('HandOffToHumanUseCase', () => {
  let repository: jest.Mocked<ConversationRepositoryPort>;
  let notifier: jest.Mocked<HandoffNotifierPort>;
  let handoffs: jest.Mocked<ConversationHandoffRepositoryPort>;
  let useCase: HandOffToHumanUseCase;

  beforeEach(() => {
    repository = {
      findById: jest.fn(),
      findByExternalId: jest.fn(),
      listByStatus: jest.fn(),
      save: jest.fn().mockResolvedValue(undefined),
    };
    notifier = { notify: jest.fn().mockResolvedValue(undefined) };
    handoffs = { record: jest.fn().mockResolvedValue(undefined) };
    useCase = new HandOffToHumanUseCase(repository, notifier, handoffs);
  });

  it('moves the conversation to WAITING_HUMAN and notifies the business with the reason', async () => {
    repository.findById.mockResolvedValue(conversationIn(ConversationStatus.OPEN));

    const result = await useCase.execute('conv_1', 'wants a person');

    expect(result).toEqual({ outcome: 'HANDED_OFF' });
    expect(repository.save.mock.calls[0][0].status).toBe(ConversationStatus.WAITING_HUMAN);
    expect(notifier.notify).toHaveBeenCalledWith({
      type: 'conversation.escalated',
      tenantId: 'tenant_1',
      conversationId: 'conv_1',
      channel: ChannelType.WHATSAPP,
      contact: CONTACT,
      reason: 'wants a person',
    });
    expect(handoffs.record).toHaveBeenCalledTimes(1);
    expect(handoffs.record).toHaveBeenCalledWith({ tenantId: 'tenant_1', conversationId: 'conv_1' });
  });

  it('does nothing (no save, no second notice) when a human already owns it', async () => {
    repository.findById.mockResolvedValue(conversationIn(ConversationStatus.WAITING_HUMAN));

    expect(await useCase.execute('conv_1', 'x')).toEqual({ outcome: 'ALREADY_WITH_HUMAN' });
    expect(repository.save).not.toHaveBeenCalled();
    expect(notifier.notify).not.toHaveBeenCalled();
    expect(handoffs.record).not.toHaveBeenCalled();
  });

  it('reports NOT_ALLOWED (does not throw) when the status forbids the hand-off', async () => {
    repository.findById.mockResolvedValue(conversationIn(ConversationStatus.ARCHIVED));

    expect(await useCase.execute('conv_1', 'x')).toEqual({
      outcome: 'NOT_ALLOWED',
      status: ConversationStatus.ARCHIVED,
    });
    expect(repository.save).not.toHaveBeenCalled();
    expect(notifier.notify).not.toHaveBeenCalled();
    expect(handoffs.record).not.toHaveBeenCalled();
  });

  it('reports NOT_FOUND for an unknown conversation', async () => {
    repository.findById.mockResolvedValue(null);

    expect(await useCase.execute('conv_1', 'x')).toEqual({ outcome: 'NOT_FOUND' });
    expect(handoffs.record).not.toHaveBeenCalled();
  });
});
