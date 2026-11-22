import type { AIEnginePort, AIToolCall, AIToolExecutionResult, NormalizedMessage } from '../../domain';
import { ChannelType, MessageDirection } from '../../domain';
import type { AiEngineResolver } from './ai-engine-resolver.service';
import { BotTurnService, MAX_TOOL_ITERATIONS } from './bot-turn.service';

const MESSAGE: NormalizedMessage = {
  id: 'm1',
  tenantId: 'tenant_1',
  channel: ChannelType.WHATSAPP,
  externalConversationId: '52199',
  externalMessageId: 'wamid.1',
  sender: { externalId: '52199' },
  direction: MessageDirection.INBOUND,
  content: { type: 'TEXT', text: '¿Dónde está mi pedido?' },
  timestamp: new Date('2026-11-22T10:00:00Z'),
};
const CALL: AIToolCall = { id: 'call_1', name: 'get_order_status', arguments: { orderCode: 'ORD-1' } };
const RESULT: AIToolExecutionResult = {
  toolCallId: 'call_1',
  toolName: 'get_order_status',
  succeeded: true,
  output: { status: 'SHIPPED' },
};

describe('BotTurnService', () => {
  let engine: jest.Mocked<AIEnginePort>;
  let executeTool: jest.Mock;
  let service: BotTurnService;

  beforeEach(() => {
    engine = { decide: jest.fn() };
    executeTool = jest.fn().mockResolvedValue(RESULT);
    service = new BotTurnService({ resolve: jest.fn().mockResolvedValue(engine) } as unknown as AiEngineResolver);
  });

  const run = () =>
    service.run({
      tenantId: 'tenant_1',
      conversationId: 'conv_1',
      systemPrompt: 'Sos el bot de Acme.',
      history: [],
      incomingMessage: MESSAGE,
      tools: [],
      executeTool,
    });

  it('answers directly when the engine replies with text', async () => {
    engine.decide.mockResolvedValue({ type: 'MESSAGE', content: 'Hola' });

    await expect(run()).resolves.toEqual({
      decision: { type: 'MESSAGE', content: 'Hola' },
      toolResults: [],
      loopExceeded: false,
    });
    expect(engine.decide).toHaveBeenCalledWith(expect.objectContaining({ systemPrompt: 'Sos el bot de Acme.' }));
  });

  it('runs the requested tool and asks again with its result in the history', async () => {
    engine.decide
      .mockResolvedValueOnce({ type: 'TOOL_CALL', toolCalls: [CALL] })
      .mockResolvedValueOnce({ type: 'MESSAGE', content: 'Está en camino.' });

    const result = await run();

    expect(executeTool).toHaveBeenCalledTimes(1);
    expect(executeTool).toHaveBeenCalledWith(CALL);
    expect(result.toolResults).toEqual([RESULT]);
    expect(engine.decide.mock.calls[1][0].history.length).toBeGreaterThan(0);
    expect(result.decision).toEqual({ type: 'MESSAGE', content: 'Está en camino.' });
  });

  it('stops after the maximum rounds of tools and says so', async () => {
    engine.decide.mockResolvedValue({ type: 'TOOL_CALL', toolCalls: [CALL] });

    const result = await run();

    expect(executeTool).toHaveBeenCalledTimes(MAX_TOOL_ITERATIONS);
    expect(result.loopExceeded).toBe(true);
  });
});
