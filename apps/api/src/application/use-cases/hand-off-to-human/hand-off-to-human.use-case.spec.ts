import type {
  AutoAssignmentQueryPort,
  ConversationAssignmentEventRepositoryPort,
  ConversationHandoffRepositoryPort,
  ConversationRepositoryPort,
  HandoffNotifierPort,
  SummaryQueuePort,
} from '../../../domain';
import { AssignmentEventType, ChannelType, Conversation, ConversationStatus } from '../../../domain';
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
  let summaryQueue: jest.Mocked<SummaryQueuePort>;
  let autoAssignment: jest.Mocked<AutoAssignmentQueryPort>;
  let events: jest.Mocked<ConversationAssignmentEventRepositoryPort>;
  let useCase: HandOffToHumanUseCase;
  const NOW = new Date('2026-11-25T15:00:00Z');

  beforeEach(() => {
    repository = {
      findById: jest.fn(),
      findByExternalId: jest.fn(),
      listByStatus: jest.fn(),
      assignIfUnchanged: jest.fn().mockResolvedValue(true),
      transitionIf: jest.fn().mockResolvedValue(true),
      save: jest.fn().mockResolvedValue(undefined),
    };
    notifier = { notify: jest.fn().mockResolvedValue(undefined) };
    handoffs = { record: jest.fn().mockResolvedValue(undefined) };
    summaryQueue = { enqueue: jest.fn().mockResolvedValue(undefined) };
    autoAssignment = {
      isEnabled: jest.fn().mockResolvedValue(false),
      setEnabled: jest.fn(),
      candidates: jest.fn().mockResolvedValue([]),
    };
    events = { save: jest.fn().mockResolvedValue(undefined) };
    useCase = new HandOffToHumanUseCase(
      repository,
      notifier,
      handoffs,
      summaryQueue,
      autoAssignment,
      events,
      () => NOW,
    );
  });

  it('moves the conversation to WAITING_HUMAN and notifies the business with the reason', async () => {
    repository.findById.mockResolvedValue(conversationIn(ConversationStatus.OPEN));

    const result = await useCase.execute('conv_1', 'wants a person');

    expect(result).toEqual({ outcome: 'HANDED_OFF' });
    const [handedOff, expected] = repository.transitionIf.mock.calls[0];
    expect(handedOff.status).toBe(ConversationStatus.WAITING_HUMAN);
    expect(expected).toBe(ConversationStatus.OPEN);
    expect(repository.save).not.toHaveBeenCalled();
    expect(notifier.notify).toHaveBeenCalledWith({
      type: 'conversation.escalated',
      tenantId: 'tenant_1',
      conversationId: 'conv_1',
      channel: ChannelType.WHATSAPP,
      contact: CONTACT,
      reason: 'wants a person',
    });
    expect(handoffs.record).toHaveBeenCalledTimes(1);
    expect(handoffs.record).toHaveBeenCalledWith({
      tenantId: 'tenant_1',
      conversationId: 'conv_1',
      reason: 'wants a person',
    });
  });

  it('does nothing (no save, no second notice) when a human already owns it', async () => {
    repository.findById.mockResolvedValue(conversationIn(ConversationStatus.WAITING_HUMAN));

    expect(await useCase.execute('conv_1', 'x')).toEqual({ outcome: 'ALREADY_WITH_HUMAN' });
    expect(repository.transitionIf).not.toHaveBeenCalled();
    expect(notifier.notify).not.toHaveBeenCalled();
    expect(handoffs.record).not.toHaveBeenCalled();
  });

  it('reports NOT_ALLOWED (does not throw) when the status forbids the hand-off', async () => {
    repository.findById.mockResolvedValue(conversationIn(ConversationStatus.ARCHIVED));

    expect(await useCase.execute('conv_1', 'x')).toEqual({
      outcome: 'NOT_ALLOWED',
      status: ConversationStatus.ARCHIVED,
    });
    expect(repository.transitionIf).not.toHaveBeenCalled();
    expect(notifier.notify).not.toHaveBeenCalled();
    expect(handoffs.record).not.toHaveBeenCalled();
  });

  it('reports NOT_FOUND for an unknown conversation', async () => {
    repository.findById.mockResolvedValue(null);

    expect(await useCase.execute('conv_1', 'x')).toEqual({ outcome: 'NOT_FOUND' });
    expect(handoffs.record).not.toHaveBeenCalled();
  });

  it('lands unassigned even if an old assignee was left on the conversation', async () => {
    repository.findById.mockResolvedValue(
      conversationIn(ConversationStatus.OPEN).assignTo('u_ana', new Date()).transitionTo(ConversationStatus.OPEN),
    );

    await useCase.execute('conv_1', 'wants a person');

    expect(repository.transitionIf.mock.calls[0][0].assignedUserId).toBeNull();
  });

  it('does not notify again when a person took the conversation meanwhile', async () => {
    repository.findById.mockResolvedValue(conversationIn(ConversationStatus.OPEN));
    repository.transitionIf.mockResolvedValue(false);

    expect(await useCase.execute('conv_1', 'x')).toEqual({ outcome: 'ALREADY_WITH_HUMAN' });
    expect(notifier.notify).not.toHaveBeenCalled();
    expect(handoffs.record).not.toHaveBeenCalled();
  });

  it('asks for a summary of the conversation once it is handed off', async () => {
    repository.findById.mockResolvedValue(conversationIn(ConversationStatus.OPEN));

    await useCase.execute('conv_1', 'x');

    expect(summaryQueue.enqueue).toHaveBeenCalledWith({ tenantId: 'tenant_1', conversationId: 'conv_1' });
  });

  it('still hands off when the summary cannot be queued', async () => {
    repository.findById.mockResolvedValue(conversationIn(ConversationStatus.OPEN));
    summaryQueue.enqueue.mockRejectedValue(new Error('redis down'));

    await expect(useCase.execute('conv_1', 'x')).resolves.toEqual({ outcome: 'HANDED_OFF' });
  });

  it('asks for no summary when it did not hand off', async () => {
    repository.findById.mockResolvedValue(conversationIn(ConversationStatus.WAITING_HUMAN));

    await useCase.execute('conv_1', 'x');

    expect(summaryQueue.enqueue).not.toHaveBeenCalled();
  });

  it('does not wait for the summary queue (a Redis outage must not hold the hand-off)', async () => {
    repository.findById.mockResolvedValue(conversationIn(ConversationStatus.OPEN));
    summaryQueue.enqueue.mockReturnValue(new Promise<void>(() => undefined));

    await expect(useCase.execute('conv_1', 'x')).resolves.toEqual({ outcome: 'HANDED_OFF' });
  });

  describe('automatic assignment', () => {
    const JUAN = { userId: 'u_juan', name: 'Juan', openConversations: 0, lastAssignedAt: null };

    beforeEach(() => {
      repository.findById.mockResolvedValue(conversationIn(ConversationStatus.OPEN));
      autoAssignment.isEnabled.mockResolvedValue(true);
      autoAssignment.candidates.mockResolvedValue([
        { userId: 'u_ana', name: 'Ana', openConversations: 2, lastAssignedAt: null },
        JUAN,
      ]);
    });

    it('gives the conversation to the available person with the fewest open ones, and marks it', async () => {
      await expect(useCase.execute('conv_1', 'wants a person')).resolves.toEqual({ outcome: 'HANDED_OFF' });

      expect(autoAssignment.candidates).toHaveBeenCalledWith('tenant_1');
      const [assigned, expectedAssignee] = repository.assignIfUnchanged.mock.calls[0];
      expect(assigned).toMatchObject({ assignedUserId: 'u_juan', status: ConversationStatus.WAITING_HUMAN });
      expect(assigned.assignedAt).toEqual(NOW);
      expect(expectedAssignee).toBeNull();
      expect(events.save).toHaveBeenCalledWith({
        tenantId: 'tenant_1',
        conversationId: 'conv_1',
        type: AssignmentEventType.AUTO_ASSIGNED,
        actorUserId: 'u_juan',
        actorName: 'Juan',
        fromName: null,
        at: NOW,
      });
    });

    it('leaves it for whoever takes it when the company has it turned off', async () => {
      autoAssignment.isEnabled.mockResolvedValue(false);

      await useCase.execute('conv_1', 'wants a person');

      expect(autoAssignment.candidates).not.toHaveBeenCalled();
      expect(repository.assignIfUnchanged).not.toHaveBeenCalled();
    });

    it('leaves it unassigned when nobody is available', async () => {
      autoAssignment.candidates.mockResolvedValue([]);

      await useCase.execute('conv_1', 'wants a person');

      expect(repository.assignIfUnchanged).not.toHaveBeenCalled();
      expect(events.save).not.toHaveBeenCalled();
    });

    it('does not mark it when someone took it meanwhile', async () => {
      repository.assignIfUnchanged.mockResolvedValue(false);

      await useCase.execute('conv_1', 'wants a person');

      expect(events.save).not.toHaveBeenCalled();
    });

    it('never fails the hand-off because the assignment failed', async () => {
      autoAssignment.candidates.mockRejectedValue(new Error('database down'));

      await expect(useCase.execute('conv_1', 'wants a person')).resolves.toEqual({ outcome: 'HANDED_OFF' });
      expect(notifier.notify).toHaveBeenCalled();
    });
  });
});
