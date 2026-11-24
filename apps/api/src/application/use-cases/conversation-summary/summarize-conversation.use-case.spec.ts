import type {
  AIEnginePort,
  ConversationDetail,
  ConversationSummaryRepositoryPort,
  ConversationTimelineItem,
  PortalConversationQueryPort,
} from '../../../domain';
import {
  AIEngineError,
  ChannelType,
  ConversationStatus,
  MessageDeliveryStatus,
  MessageDirection,
} from '../../../domain';
import { ConversationNotFoundError, NothingToSummarizeError, SummaryFailedError } from '../../errors/application.error';
import type { AiEngineResolver } from '../../services/ai-engine-resolver.service';
import {
  SUMMARY_CONTEXT_MESSAGES,
  SUMMARY_MAX_CHARS,
  SUMMARY_PROMPT,
  SummarizeConversationUseCase,
} from './summarize-conversation.use-case';

const NOW = new Date('2026-11-22T12:00:00Z');
const at = (minutes: number) => new Date(NOW.getTime() - (100 - minutes) * 60_000);

function message(index: number, fromCustomer: boolean, text = `mensaje ${index}`): ConversationTimelineItem {
  return {
    kind: 'message',
    id: `m${index}`,
    direction: fromCustomer ? MessageDirection.INBOUND : MessageDirection.OUTBOUND,
    content: { type: 'TEXT', text },
    deliveryStatus: MessageDeliveryStatus.SENT,
    sentBy: null,
    at: at(index),
  };
}

function detail(timeline: ConversationTimelineItem[]): ConversationDetail {
  return {
    summary: {
      id: 'conv_1',
      channel: ChannelType.WHATSAPP,
      contact: { externalId: '52199', displayName: 'Laura' },
      status: ConversationStatus.WAITING_HUMAN,
      lastMessageAt: NOW,
      lastMessagePreview: null,
      hasLead: false,
      hasHandoff: true,
      assignee: null,
    },
    timeline,
    replyWindowEndsAt: null,
    aiSummary: null,
  };
}

describe('SummarizeConversationUseCase', () => {
  let engine: jest.Mocked<AIEnginePort>;
  let resolver: { resolve: jest.Mock };
  let query: jest.Mocked<PortalConversationQueryPort>;
  let summaries: jest.Mocked<ConversationSummaryRepositoryPort>;
  let useCase: SummarizeConversationUseCase;

  beforeEach(() => {
    engine = { decide: jest.fn().mockResolvedValue({ type: 'MESSAGE', content: 'Quiere cambiar la talla.' }) };
    resolver = { resolve: jest.fn().mockResolvedValue(engine) };
    query = {
      list: jest.fn(),
      counts: jest.fn(),
      contactProfile: jest.fn().mockResolvedValue(null),
      detail: jest.fn().mockResolvedValue(detail([message(1, true), message(2, false)])),
    };
    summaries = { save: jest.fn().mockResolvedValue(undefined), latest: jest.fn() };
    useCase = new SummarizeConversationUseCase(resolver as unknown as AiEngineResolver, query, summaries, () => NOW);
  });

  const run = (trigger: 'HANDOFF' | 'MANUAL' = 'HANDOFF', actor?: { userId: string; name: string }) =>
    useCase.execute({ tenantId: 'tenant_1', conversationId: 'conv_1', trigger, actor });

  it('asks the company engine, with the summary prompt and no tools', async () => {
    await run();

    expect(resolver.resolve).toHaveBeenCalledWith('tenant_1');
    expect(engine.decide).toHaveBeenCalledWith(
      expect.objectContaining({ tenantId: 'tenant_1', systemPrompt: SUMMARY_PROMPT, availableTools: [] }),
    );
  });

  it('reads only the last messages, plus what the bot did since then', async () => {
    const timeline: ConversationTimelineItem[] = [];
    for (let index = 1; index <= 45; index += 1) timeline.push(message(index, index % 2 === 1));
    timeline.push({ kind: 'tool', toolName: 'consultar_pedido', succeeded: true, countedAsLead: false, at: at(46) });
    timeline.push({ kind: 'tool', toolName: 'viejo', succeeded: true, countedAsLead: false, at: at(0) });
    query.detail.mockResolvedValue(detail(timeline));

    await run();

    const [input] = engine.decide.mock.calls[0];
    expect(input.history).toHaveLength(1);
    expect(input.history[0].role).toBe('USER');
    const lines = input.history[0].content.split('\n');
    expect(lines.filter((line) => /^(Cliente|Bot): mensaje/.test(line))).toHaveLength(SUMMARY_CONTEXT_MESSAGES);
    expect(lines).toContain('Acción del bot: consultar_pedido (ok)');
    expect(lines.some((line) => line.includes('viejo'))).toBe(false);
  });

  it('stores the summary trimmed to its maximum length, with its trigger and who asked', async () => {
    engine.decide.mockResolvedValue({ type: 'MESSAGE', content: `  ${'a'.repeat(700)}  ` });

    const record = await run('MANUAL', { userId: 'u_ana', name: 'Ana' });

    expect(record.text).toHaveLength(SUMMARY_MAX_CHARS);
    expect(summaries.save).toHaveBeenCalledWith({
      tenantId: 'tenant_1',
      conversationId: 'conv_1',
      text: 'a'.repeat(SUMMARY_MAX_CHARS),
      trigger: 'MANUAL',
      requestedByUserId: 'u_ana',
      requestedByName: 'Ana',
      at: NOW,
    });
  });

  it('fails without storing anything when the engine does not answer with text', async () => {
    engine.decide.mockResolvedValue({ type: 'TOOL_CALL', toolCalls: [] });

    await expect(run()).rejects.toThrow(SummaryFailedError);
    expect(summaries.save).not.toHaveBeenCalled();
  });

  it('does not call the engine when the customer never wrote', async () => {
    query.detail.mockResolvedValue(detail([message(1, false)]));

    await expect(run()).rejects.toThrow(NothingToSummarizeError);
    expect(engine.decide).not.toHaveBeenCalled();
  });

  it('a conversation of another company is not found', async () => {
    query.detail.mockResolvedValue(null);

    await expect(run()).rejects.toThrow(ConversationNotFoundError);
  });

  it('reports an engine failure as a summary failure, keeping whether it can be retried', async () => {
    engine.decide.mockRejectedValue(new AIEngineError('invalid api key', false));

    const error = (await run().catch((caught: unknown) => caught)) as SummaryFailedError;

    expect(error).toBeInstanceOf(SummaryFailedError);
    expect(error.message).toBe(
      'No pudimos resumir la conversación: revisá la configuración del motor de IA de la empresa.',
    );
    expect(error.message).not.toContain('invalid api key');
    expect(error.retryable).toBe(false);
  });

  it('says the engine is not available, without its raw error, when it may pass later', async () => {
    engine.decide.mockRejectedValue(new AIEngineError('HTTP 503 upstream overloaded sk-live-123', true));

    const error = (await run().catch((caught: unknown) => caught)) as SummaryFailedError;

    expect(error.message).toBe(
      'No pudimos resumir la conversación: el motor de IA no está disponible, probá en unos minutos.',
    );
    expect(error.retryable).toBe(true);
  });

  it('labels who wrote each line of the transcript', async () => {
    query.detail.mockResolvedValue(
      detail([
        message(1, true, 'Quiero cambiar la talla'),
        { ...message(2, false, 'Te ayudo'), sentBy: { name: 'Ana' } } as ConversationTimelineItem,
        message(3, false, 'Listo'),
      ]),
    );

    await run();

    const [input] = engine.decide.mock.calls[0];
    expect(input.history[0].content).toBe('Cliente: Quiero cambiar la talla\nAna (equipo): Te ayudo\nBot: Listo');
  });
});
