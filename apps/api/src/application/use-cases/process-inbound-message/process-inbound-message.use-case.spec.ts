import type {
  AIDecisionResult,
  AIEnginePort,
  AIToolExecutionLogRepositoryPort,
  AIToolHandlerPort,
  ChannelAdapterPort,
  ConversationRepositoryPort,
  HandoffNotifierPort,
  MessageRepositoryPort,
  NormalizedMessage,
  TenantChannelContext,
  TenantRepositoryPort,
} from '../../../domain';
import {
  ChannelType,
  Conversation,
  ConversationStatus,
  MessageDeliveryStatus,
  MessageDirection,
  Tenant,
} from '../../../domain';
import { TenantNotFoundError } from '../../errors/application.error';
import { AiEngineResolver } from '../../services/ai-engine-resolver.service';
import { AiToolHandlerRegistryService } from '../../services/ai-tool-handler-registry.service';
import { ChannelAdapterRegistryService } from '../../services/channel-adapter-registry.service';
import { ReplySenderService } from '../../services/reply-sender.service';
import { ExecuteAIToolCallUseCase } from '../execute-ai-tool-call/execute-ai-tool-call.use-case';
import { EnterPipelineOnLeadUseCase } from '../pipeline/pipeline.use-case';
import { pipelineRepositoryMock } from '../../../testing/pipeline-fixtures';
import { HandOffToHumanUseCase } from '../hand-off-to-human/hand-off-to-human.use-case';
import { ResolveTenantContextUseCase } from '../resolve-tenant-context/resolve-tenant-context.use-case';
import { LOOP_EXCEEDED_HANDOFF_REASON, ProcessInboundMessageUseCase } from './process-inbound-message.use-case';

const TENANT_ID = 'tenant_1';
const CONTACT = { externalId: '5215500000000', displayName: 'Jane Doe' };
const RECEIVED_AT = new Date('2026-03-01T10:00:00Z');
const SENT_AT = new Date('2026-03-01T10:00:05Z');

const TENANT_CONTEXT: TenantChannelContext = {
  tenantId: TENANT_ID,
  channel: ChannelType.WHATSAPP,
  credentials: { appSecret: 'secret' },
  aiSystemPrompt: 'You are Acme support.',
  isActive: true,
};

// RECEIVED_AT is Sunday 05:00 in Bogotá: closed on Sundays, open on Mondays from 08:00.
const OFFICE = { from: '08:00', to: '18:00' };
const WEEKDAYS_ONLY = { mon: OFFICE, tue: OFFICE, wed: OFFICE, thu: OFFICE, fri: OFFICE, sat: null, sun: null };
const OUT_OF_HOURS_CONTEXT: TenantChannelContext = {
  ...TENANT_CONTEXT,
  businessHours: { timeZone: 'America/Bogota', weekly: WEEKDAYS_ONLY },
  outOfHoursMessage: 'Volvemos {{apertura}}.',
};
const IN_HOURS_CONTEXT: TenantChannelContext = {
  ...OUT_OF_HOURS_CONTEXT,
  businessHours: { timeZone: 'America/Bogota', weekly: { ...WEEKDAYS_ONLY, sun: { from: '00:00', to: '23:59' } } },
};

const INBOUND: NormalizedMessage = {
  id: 'msg_in_1',
  tenantId: TENANT_ID,
  channel: ChannelType.WHATSAPP,
  externalConversationId: CONTACT.externalId,
  externalMessageId: 'wamid.in1',
  sender: CONTACT,
  direction: MessageDirection.INBOUND,
  content: { type: 'TEXT', text: '¿Dónde está mi pedido ORD-1234?' },
  timestamp: RECEIVED_AT,
};

const ESCALATE_CALL: AIDecisionResult = {
  type: 'TOOL_CALL',
  toolCalls: [{ id: 'call_esc', name: 'escalate_to_human', arguments: { reason: 'Quiere un asesor' } }],
};

const TOOL_CALL: AIDecisionResult = {
  type: 'TOOL_CALL',
  toolCalls: [{ id: 'call_1', name: 'get_order_status', arguments: { orderId: 'ORD-1234' } }],
};

function existingConversation(): Conversation {
  return Conversation.create({
    id: 'conv_existing',
    tenantId: TENANT_ID,
    channel: ChannelType.WHATSAPP,
    externalConversationId: CONTACT.externalId,
    contact: CONTACT,
    status: ConversationStatus.OPEN,
    lastMessageAt: new Date('2026-02-01T00:00:00Z'),
  });
}

describe('ProcessInboundMessageUseCase', () => {
  let tenantRepository: jest.Mocked<TenantRepositoryPort>;
  let conversationRepository: jest.Mocked<ConversationRepositoryPort>;
  let messageRepository: jest.Mocked<MessageRepositoryPort>;
  let executionLog: jest.Mocked<AIToolExecutionLogRepositoryPort>;
  let aiEngine: jest.Mocked<AIEnginePort>;
  let whatsapp: jest.Mocked<ChannelAdapterPort>;
  let getOrderStatus: jest.Mocked<AIToolHandlerPort>;
  let handoffNotifier: jest.Mocked<HandoffNotifierPort>;
  let taggingQueue: { afterSilence: jest.Mock; now: jest.Mock };
  let useCase: ProcessInboundMessageUseCase;

  beforeEach(() => {
    tenantRepository = {
      findById: jest
        .fn()
        .mockResolvedValue(Tenant.create({ id: TENANT_ID, name: 'Acme', isActive: true, createdAt: RECEIVED_AT })),
      findChannelContext: jest.fn().mockResolvedValue(TENANT_CONTEXT),
    };
    conversationRepository = {
      findById: jest.fn(),
      findByExternalId: jest.fn().mockResolvedValue(null),
      listByStatus: jest.fn(),
      assignIfUnchanged: jest.fn().mockResolvedValue(true),
      transitionIf: jest.fn().mockResolvedValue(true),
      save: jest.fn().mockResolvedValue(undefined),
    };
    handoffNotifier = { notify: jest.fn().mockResolvedValue(undefined) };
    taggingQueue = { afterSilence: jest.fn().mockResolvedValue(undefined), now: jest.fn() };
    messageRepository = {
      save: jest.fn().mockResolvedValue(undefined),
      listByConversation: jest.fn().mockResolvedValue([INBOUND]),
      findReplyTo: jest.fn().mockResolvedValue(null),
      markSent: jest.fn().mockResolvedValue(undefined),
      discard: jest.fn().mockResolvedValue(undefined),
    };
    executionLog = { record: jest.fn().mockResolvedValue(undefined) };
    aiEngine = { decide: jest.fn() };
    whatsapp = {
      channel: ChannelType.WHATSAPP,
      verifyWebhookSignature: jest.fn(),
      normalizeInbound: jest.fn(),
      sendOutbound: jest.fn().mockResolvedValue({ externalMessageId: 'wamid.out1', sentAt: SENT_AT }),
    };
    getOrderStatus = {
      definition: { name: 'get_order_status', description: 'Looks up an order.', parametersSchema: {} },
      execute: jest.fn().mockResolvedValue({
        toolCallId: 'call_1',
        toolName: 'get_order_status',
        succeeded: true,
        output: { found: true, status: 'SHIPPED' },
      }),
    };

    // Stands in for escalate_to_human: the hand-off itself is the test's findById answer.
    const escalate: jest.Mocked<AIToolHandlerPort> = {
      definition: { name: 'escalate_to_human', description: 'Hands off.', parametersSchema: {} },
      execute: jest.fn().mockResolvedValue({
        toolCallId: 'call_esc',
        toolName: 'escalate_to_human',
        succeeded: true,
        output: { escalated: true },
      }),
    };
    const toolRegistry = new AiToolHandlerRegistryService([getOrderStatus, escalate], {
      toolsFor: jest.fn().mockResolvedValue([]),
    });
    useCase = new ProcessInboundMessageUseCase(
      new ResolveTenantContextUseCase(tenantRepository),
      new ExecuteAIToolCallUseCase(
        toolRegistry,
        executionLog,
        new EnterPipelineOnLeadUseCase(pipelineRepositoryMock()),
      ),
      new HandOffToHumanUseCase(
        conversationRepository,
        handoffNotifier,
        { record: jest.fn().mockResolvedValue(undefined) },
        { enqueue: jest.fn().mockResolvedValue(undefined) },
        // Automatic assignment is off here: HandOffToHumanUseCase's own spec covers it.
        {
          isEnabled: jest.fn().mockResolvedValue(false),
          setEnabled: jest.fn(),
          candidates: jest.fn().mockResolvedValue([]),
        },
        { save: jest.fn().mockResolvedValue(undefined) },
      ),
      new ReplySenderService(new ChannelAdapterRegistryService([whatsapp]), messageRepository),
      toolRegistry,
      conversationRepository,
      messageRepository,
      // No tenant has its own engine here: every decision comes from the platform engine.
      new AiEngineResolver(
        { find: jest.fn().mockResolvedValue(null), upsert: jest.fn(), remove: jest.fn(), recordError: jest.fn() },
        { create: jest.fn() },
        aiEngine,
      ),
      handoffNotifier,
      taggingQueue,
      () => RECEIVED_AT,
    );
  });

  describe('conversation resolution', () => {
    beforeEach(() => {
      aiEngine.decide.mockResolvedValue({ type: 'NO_ACTION', reason: 'test' });
    });

    let startedAt: number;
    beforeEach(() => {
      startedAt = Date.now();
    });

    it('opens a new conversation for an unknown contact', async () => {
      const result = await useCase.execute({ message: INBOUND });

      const saved = conversationRepository.save.mock.calls[0][0];
      expect(saved.status).toBe(ConversationStatus.OPEN);
      expect(saved.tenantId).toBe(TENANT_ID);
      expect(saved.externalConversationId).toBe(CONTACT.externalId);
      expect(saved.contact).toEqual(CONTACT);
      expect(saved.lastMessageAt.getTime()).toBeGreaterThanOrEqual(startedAt);
      expect(result.conversationId).toBe(saved.id);
    });

    it('sorts the conversation by when the message arrived, not by the clock of the channel', async () => {
      // Meta's dashboard samples (and delayed retries) carry old timestamps.
      const fromThePast = { ...INBOUND, timestamp: new Date('2017-09-08T20:36:28Z') };

      await useCase.execute({ message: fromThePast });

      const saved = conversationRepository.save.mock.calls[0][0];
      expect(saved.lastMessageAt.getTime()).toBeGreaterThanOrEqual(startedAt);
    });

    it('reuses the existing conversation and bumps its last message time', async () => {
      conversationRepository.findByExternalId.mockResolvedValue(existingConversation());

      const result = await useCase.execute({ message: INBOUND });

      expect(conversationRepository.findByExternalId).toHaveBeenCalledWith(
        TENANT_ID,
        ChannelType.WHATSAPP,
        CONTACT.externalId,
      );
      const saved = conversationRepository.save.mock.calls[0][0];
      expect(saved.id).toBe('conv_existing');
      expect(saved.lastMessageAt.getTime()).toBeGreaterThanOrEqual(startedAt);
      expect(result.conversationId).toBe('conv_existing');
    });

    it('persists the inbound message before asking the AI engine', async () => {
      await useCase.execute({ message: INBOUND });

      expect(messageRepository.save).toHaveBeenCalledWith(INBOUND);
      expect(messageRepository.save.mock.invocationCallOrder[0]).toBeLessThan(
        aiEngine.decide.mock.invocationCallOrder[0],
      );
    });
  });

  it('gives the AI engine the tenant prompt, the recent history, the registered tools and the message', async () => {
    aiEngine.decide.mockResolvedValue({ type: 'NO_ACTION', reason: 'test' });
    conversationRepository.findByExternalId.mockResolvedValue(existingConversation());

    await useCase.execute({ message: INBOUND });

    expect(messageRepository.listByConversation).toHaveBeenCalledWith('conv_existing', 20);
    expect(aiEngine.decide).toHaveBeenCalledWith({
      tenantId: TENANT_ID,
      conversationId: 'conv_existing',
      systemPrompt: 'You are Acme support.',
      history: [{ role: 'USER', content: '¿Dónde está mi pedido ORD-1234?' }],
      availableTools: [getOrderStatus.definition, expect.objectContaining({ name: 'escalate_to_human' })],
      incomingMessage: INBOUND,
    });
  });

  describe('replying (outbox)', () => {
    const REPLY_TEXT = 'Tu pedido está en camino.';

    function pendingReply(): NormalizedMessage {
      return {
        id: 'reply_1',
        tenantId: TENANT_ID,
        channel: ChannelType.WHATSAPP,
        externalConversationId: CONTACT.externalId,
        externalMessageId: 'pending:reply_1',
        sender: { externalId: TENANT_ID },
        direction: MessageDirection.OUTBOUND,
        content: { type: 'TEXT', text: REPLY_TEXT },
        timestamp: RECEIVED_AT,
        deliveryStatus: MessageDeliveryStatus.PENDING,
        inReplyToExternalMessageId: INBOUND.externalMessageId,
      };
    }

    it('sends the goodbye of the bot that handed the conversation off in this same turn', async () => {
      // The hand-off moved it to WAITING_HUMAN and assigned it to an available agent: the customer
      // must still read the bot's goodbye.
      aiEngine.decide
        .mockResolvedValueOnce(ESCALATE_CALL)
        .mockResolvedValueOnce({ type: 'MESSAGE', content: REPLY_TEXT });
      conversationRepository.findById.mockImplementation((id: string) =>
        Promise.resolve(
          Conversation.create({
            id,
            tenantId: TENANT_ID,
            channel: ChannelType.WHATSAPP,
            externalConversationId: CONTACT.externalId,
            contact: CONTACT,
            status: ConversationStatus.WAITING_HUMAN,
            lastMessageAt: RECEIVED_AT,
          }).assignTo('u_ana', RECEIVED_AT),
        ),
      );

      const result = await useCase.execute({ message: INBOUND });

      expect(whatsapp.sendOutbound).toHaveBeenCalledWith(
        expect.objectContaining({ content: { type: 'TEXT', text: REPLY_TEXT } }),
        TENANT_CONTEXT,
      );
      expect(result.outcome).toBe('REPLIED');
    });

    it('does not send the bot reply when a human took the conversation while the AI was thinking', async () => {
      aiEngine.decide.mockResolvedValue({ type: 'MESSAGE', content: REPLY_TEXT });
      conversationRepository.findById.mockImplementation((id: string) =>
        Promise.resolve(
          Conversation.create({
            id,
            tenantId: TENANT_ID,
            channel: ChannelType.WHATSAPP,
            externalConversationId: CONTACT.externalId,
            contact: CONTACT,
            status: ConversationStatus.WAITING_HUMAN,
            lastMessageAt: RECEIVED_AT,
          }).assignTo('u_ana', RECEIVED_AT),
        ),
      );

      const result = await useCase.execute({ message: INBOUND });

      expect(whatsapp.sendOutbound).not.toHaveBeenCalled();
      expect(result).toEqual({
        conversationId: expect.any(String) as string,
        outcome: 'AWAITING_HUMAN',
        reason: 'Taken by a human while the bot was answering.',
      });
    });

    it('stores the reply as PENDING before sending, then marks it SENT', async () => {
      aiEngine.decide.mockResolvedValue({ type: 'MESSAGE', content: REPLY_TEXT });

      const result = await useCase.execute({ message: INBOUND });

      expect(result).toEqual({ conversationId: expect.any(String) as string, outcome: 'REPLIED' });
      const pending = messageRepository.save.mock.calls[1][0];
      expect(pending).toMatchObject({
        tenantId: TENANT_ID,
        sender: { externalId: TENANT_ID },
        direction: MessageDirection.OUTBOUND,
        content: { type: 'TEXT', text: REPLY_TEXT },
        deliveryStatus: MessageDeliveryStatus.PENDING,
        inReplyToExternalMessageId: INBOUND.externalMessageId,
      });
      expect(messageRepository.save.mock.invocationCallOrder[1]).toBeLessThan(
        whatsapp.sendOutbound.mock.invocationCallOrder[0],
      );
      expect(whatsapp.sendOutbound).toHaveBeenCalledWith(
        {
          tenantId: TENANT_ID,
          channel: ChannelType.WHATSAPP,
          externalConversationId: CONTACT.externalId,
          recipient: CONTACT,
          content: { type: 'TEXT', text: REPLY_TEXT },
          inReplyToExternalMessageId: INBOUND.externalMessageId,
          formatMarkdown: true,
        },
        TENANT_CONTEXT,
      );
      expect(messageRepository.markSent).toHaveBeenCalledWith(TENANT_ID, pending.id, {
        externalMessageId: 'wamid.out1',
        sentAt: SENT_AT,
      });
    });

    it('leaves the reply PENDING when the send fails, so the job retry can resend it', async () => {
      aiEngine.decide.mockResolvedValue({ type: 'MESSAGE', content: REPLY_TEXT });
      whatsapp.sendOutbound.mockRejectedValueOnce(new Error('Graph API 500'));

      await expect(useCase.execute({ message: INBOUND })).rejects.toThrow('Graph API 500');
      expect(messageRepository.markSent).not.toHaveBeenCalled();
    });

    it('on retry, resends a PENDING reply without asking the AI or running tools again', async () => {
      messageRepository.findReplyTo.mockResolvedValue(pendingReply());

      const result = await useCase.execute({ message: INBOUND });

      expect(messageRepository.findReplyTo).toHaveBeenCalledWith(TENANT_ID, INBOUND.externalMessageId);
      expect(aiEngine.decide).not.toHaveBeenCalled();
      expect(getOrderStatus.execute).not.toHaveBeenCalled();
      expect(whatsapp.sendOutbound).toHaveBeenCalledWith(
        expect.objectContaining({ content: { type: 'TEXT', text: REPLY_TEXT } }),
        TENANT_CONTEXT,
      );
      expect(messageRepository.markSent).toHaveBeenCalledWith(TENANT_ID, 'reply_1', {
        externalMessageId: 'wamid.out1',
        sentAt: SENT_AT,
      });
      expect(result.outcome).toBe('REPLIED');
    });

    it('on retry, does nothing more when the reply was already SENT', async () => {
      messageRepository.findReplyTo.mockResolvedValue({
        ...pendingReply(),
        deliveryStatus: MessageDeliveryStatus.SENT,
      });

      const result = await useCase.execute({ message: INBOUND });

      expect(aiEngine.decide).not.toHaveBeenCalled();
      expect(whatsapp.sendOutbound).not.toHaveBeenCalled();
      expect(result).toMatchObject({ outcome: 'REPLIED', reason: 'Reply was already sent.' });
    });
  });

  it('does not send a blank reply', async () => {
    aiEngine.decide.mockResolvedValue({ type: 'MESSAGE', content: '  \n ' });

    const result = await useCase.execute({ message: INBOUND });

    expect(result.outcome).toBe('NO_ACTION');
    expect(whatsapp.sendOutbound).not.toHaveBeenCalled();
  });

  it('does not reply on a NO_ACTION decision', async () => {
    aiEngine.decide.mockResolvedValue({ type: 'NO_ACTION', reason: 'Message is a reaction.' });

    const result = await useCase.execute({ message: INBOUND });

    expect(result).toMatchObject({ outcome: 'NO_ACTION', reason: 'Message is a reaction.' });
    expect(whatsapp.sendOutbound).not.toHaveBeenCalled();
    expect(messageRepository.save).toHaveBeenCalledTimes(1);
  });

  it('runs requested tools, feeds their results back to the AI and replies with the final message', async () => {
    aiEngine.decide
      .mockResolvedValueOnce(TOOL_CALL)
      .mockResolvedValueOnce({ type: 'MESSAGE', content: 'Tu pedido ORD-1234 fue enviado.' });

    const result = await useCase.execute({ message: INBOUND });

    const conversationId = result.conversationId;
    expect(getOrderStatus.execute).toHaveBeenCalledWith(TOOL_CALL.toolCalls[0], {
      tenantId: TENANT_ID,
      conversationId,
      channel: ChannelType.WHATSAPP,
      contact: CONTACT,
      inboundExternalMessageId: INBOUND.externalMessageId,
    });
    expect(executionLog.record).toHaveBeenCalledTimes(1);

    const secondInput = aiEngine.decide.mock.calls[1][0];
    expect(secondInput.history).toHaveLength(2);
    expect(secondInput.history[1]).toMatchObject({ role: 'TOOL', toolCallId: 'call_1' });
    expect(JSON.parse(secondInput.history[1].content)).toMatchObject({
      toolName: 'get_order_status',
      succeeded: true,
      output: { found: true, status: 'SHIPPED' },
    });

    expect(result.outcome).toBe('REPLIED');
    expect(whatsapp.sendOutbound).toHaveBeenCalledTimes(1);
  });

  describe('out of hours', () => {
    const GOODBYE = 'Te comunico con un asesor.';
    const handedOffNow = () =>
      conversationRepository.findById.mockImplementation((id: string) =>
        Promise.resolve(
          Conversation.create({
            id,
            tenantId: TENANT_ID,
            channel: ChannelType.WHATSAPP,
            externalConversationId: CONTACT.externalId,
            contact: CONTACT,
            status: ConversationStatus.WAITING_HUMAN,
            lastMessageAt: RECEIVED_AT,
          }),
        ),
      );
    const sentTexts = () =>
      whatsapp.sendOutbound.mock.calls.map(([outbound]) => (outbound.content as { text: string }).text);

    it('tells when the team is back after the goodbye of a bot that handed off out of hours', async () => {
      tenantRepository.findChannelContext.mockResolvedValue(OUT_OF_HOURS_CONTEXT);
      aiEngine.decide.mockResolvedValueOnce(ESCALATE_CALL).mockResolvedValueOnce({ type: 'MESSAGE', content: GOODBYE });
      handedOffNow();

      await useCase.execute({ message: INBOUND });

      expect(sentTexts()).toEqual([GOODBYE, 'Volvemos mañana a las 08:00.']);
    });

    it('says nothing more within the hours of the team', async () => {
      tenantRepository.findChannelContext.mockResolvedValue(IN_HOURS_CONTEXT);
      aiEngine.decide.mockResolvedValueOnce(ESCALATE_CALL).mockResolvedValueOnce({ type: 'MESSAGE', content: GOODBYE });
      handedOffNow();

      await useCase.execute({ message: INBOUND });

      expect(sentTexts()).toEqual([GOODBYE]);
    });

    it('says nothing more when the bot answered without handing off', async () => {
      tenantRepository.findChannelContext.mockResolvedValue(OUT_OF_HOURS_CONTEXT);
      aiEngine.decide.mockResolvedValue({ type: 'MESSAGE', content: GOODBYE });

      await useCase.execute({ message: INBOUND });

      expect(sentTexts()).toEqual([GOODBYE]);
    });

    it('tells when the team is back after a hand-off because the bot got stuck', async () => {
      tenantRepository.findChannelContext.mockResolvedValue(OUT_OF_HOURS_CONTEXT);
      aiEngine.decide.mockResolvedValue(TOOL_CALL);
      conversationRepository.findByExternalId.mockResolvedValue(existingConversation());
      conversationRepository.findById.mockResolvedValue(existingConversation());

      const result = await useCase.execute({ message: INBOUND });

      expect(result.outcome).toBe('ESCALATED');
      expect(sentTexts()).toEqual(['Volvemos mañana a las 08:00.']);
    });

    it('never fails the job because the out-of-hours message could not go out', async () => {
      tenantRepository.findChannelContext.mockResolvedValue(OUT_OF_HOURS_CONTEXT);
      aiEngine.decide.mockResolvedValueOnce(ESCALATE_CALL).mockResolvedValueOnce({ type: 'MESSAGE', content: GOODBYE });
      handedOffNow();
      whatsapp.sendOutbound
        .mockResolvedValueOnce({ externalMessageId: 'wamid.out1', sentAt: SENT_AT })
        .mockRejectedValueOnce(new Error('network down'));

      await expect(useCase.execute({ message: INBOUND })).resolves.toMatchObject({ outcome: 'REPLIED' });
    });
  });

  describe('tool-call loop limit', () => {
    beforeEach(() => {
      aiEngine.decide.mockResolvedValue(TOOL_CALL);
    });

    it('stops after 3 rounds, hands the conversation to a human and does not reply', async () => {
      conversationRepository.findByExternalId.mockResolvedValue(existingConversation());
      conversationRepository.findById.mockResolvedValue(existingConversation());

      const result = await useCase.execute({ message: INBOUND });

      expect(aiEngine.decide).toHaveBeenCalledTimes(4);
      expect(getOrderStatus.execute).toHaveBeenCalledTimes(3);
      expect(result.outcome).toBe('ESCALATED');
      expect(result.reason).toMatch(/handed to a human agent/);
      expect(conversationRepository.transitionIf).toHaveBeenLastCalledWith(
        expect.objectContaining({ id: 'conv_existing', status: ConversationStatus.WAITING_HUMAN }),
        ConversationStatus.OPEN,
      );
      expect(handoffNotifier.notify).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'conversation.escalated',
          conversationId: 'conv_existing',
          reason: LOOP_EXCEEDED_HANDOFF_REASON,
        }),
      );
      expect(whatsapp.sendOutbound).not.toHaveBeenCalled();
    });

    it('does not save again when a tool already escalated the conversation during the loop', async () => {
      conversationRepository.findByExternalId.mockResolvedValue(existingConversation());
      conversationRepository.findById.mockResolvedValue(
        existingConversation().transitionTo(ConversationStatus.WAITING_HUMAN),
      );

      const result = await useCase.execute({ message: INBOUND });

      expect(result.outcome).toBe('ESCALATED');
      expect(conversationRepository.save).toHaveBeenCalledTimes(1);
      expect(handoffNotifier.notify).not.toHaveBeenCalled();
    });

    it('reports ESCALATED without throwing when the status forbids the hand-off (CLOSED)', async () => {
      const closed = existingConversation().transitionTo(ConversationStatus.CLOSED);
      conversationRepository.findByExternalId.mockResolvedValue(closed);
      conversationRepository.findById.mockResolvedValue(closed);

      const result = await useCase.execute({ message: INBOUND });

      expect(result.outcome).toBe('ESCALATED');
      expect(result.reason).toMatch(/is CLOSED and cannot be handed/);
      expect(conversationRepository.save).toHaveBeenCalledTimes(1);
    });
  });

  describe('auto-tagging', () => {
    beforeEach(() => {
      aiEngine.decide.mockResolvedValue({ type: 'NO_ACTION', reason: 'test' });
    });

    it('schedules the classification of the conversation after each customer message', async () => {
      const result = await useCase.execute({ message: INBOUND });

      expect(taggingQueue.afterSilence).toHaveBeenCalledWith({
        tenantId: TENANT_ID,
        conversationId: result.conversationId,
      });
    });

    it('also schedules it while a human agent owns the conversation', async () => {
      conversationRepository.findByExternalId.mockResolvedValue(
        existingConversation().transitionTo(ConversationStatus.WAITING_HUMAN),
      );

      await useCase.execute({ message: INBOUND });

      expect(taggingQueue.afterSilence).toHaveBeenCalledWith({ tenantId: TENANT_ID, conversationId: 'conv_existing' });
    });

    it('the bot still answers when the classification cannot be scheduled', async () => {
      taggingQueue.afterSilence.mockRejectedValue(new Error('Redis down'));
      aiEngine.decide.mockResolvedValue({ type: 'MESSAGE', content: 'Hola, ¿en qué te ayudo?' });

      const result = await useCase.execute({ message: INBOUND });

      expect(result.outcome).toBe('REPLIED');
      expect(whatsapp.sendOutbound).toHaveBeenCalled();
    });
  });

  it('stays silent on conversations owned by a human agent, but still stores the message', async () => {
    conversationRepository.findByExternalId.mockResolvedValue(
      existingConversation().transitionTo(ConversationStatus.WAITING_HUMAN),
    );

    const result = await useCase.execute({ message: INBOUND });

    expect(result).toMatchObject({ conversationId: 'conv_existing', outcome: 'AWAITING_HUMAN' });
    expect(messageRepository.save).toHaveBeenCalledWith(INBOUND);
    expect(aiEngine.decide).not.toHaveBeenCalled();
    expect(whatsapp.sendOutbound).not.toHaveBeenCalled();
    expect(handoffNotifier.notify).toHaveBeenCalledWith({
      type: 'conversation.message_received',
      tenantId: TENANT_ID,
      conversationId: 'conv_existing',
      channel: ChannelType.WHATSAPP,
      contact: CONTACT,
      externalMessageId: INBOUND.externalMessageId,
      content: INBOUND.content,
    });
  });

  it('fails before touching conversations or messages when the tenant cannot be resolved', async () => {
    tenantRepository.findById.mockResolvedValue(null);

    await expect(useCase.execute({ message: INBOUND })).rejects.toThrow(TenantNotFoundError);
    expect(conversationRepository.save).not.toHaveBeenCalled();
    expect(messageRepository.save).not.toHaveBeenCalled();
    expect(aiEngine.decide).not.toHaveBeenCalled();
  });
});
