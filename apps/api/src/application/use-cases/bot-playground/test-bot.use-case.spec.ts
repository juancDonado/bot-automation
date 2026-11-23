import type { AIToolHandlerPort, BotTestExchangeRecord, NewBotTestExchange } from '../../../domain';
import { AIEngineError, type TenantRepositoryPort } from '../../../domain';
import { BotTestFailedError, TenantNotFoundError } from '../../errors/application.error';
import { type AiToolHandlerRegistryService, TenantToolset } from '../../services/ai-tool-handler-registry.service';
import type { BotTurnService } from '../../services/bot-turn.service';
import { TestBotUseCase } from './test-bot.use-case';

const ESCALATE: AIToolHandlerPort = {
  definition: { name: 'escalate_to_human', description: 'deriva', parametersSchema: {} },
  execute: jest.fn(),
};
const NOW = new Date('2026-11-23T10:00:00.000Z');

function saved(message: string, reply: string | null, index = 0): BotTestExchangeRecord {
  return {
    id: `x${index}`,
    tenantId: 'tenant_1',
    userId: 'user_1',
    systemPrompt: 'Sos el bot de Acme.',
    message,
    reply,
    outcome: reply === null ? 'NO_ACTION' : 'REPLIED',
    actions: [],
    at: NOW,
  };
}

describe('TestBotUseCase', () => {
  let run: jest.Mock;
  let stored: BotTestExchangeRecord[];
  let exchanges: { append: jest.Mock; list: jest.Mock; clear: jest.Mock; keepLatest: jest.Mock };
  let findById: jest.Mock;
  let useCase: TestBotUseCase;

  beforeEach(() => {
    run = jest.fn().mockResolvedValue({
      decision: { type: 'MESSAGE', content: 'Sí, enviamos a todo el país.' },
      toolResults: [],
      loopExceeded: false,
    });
    const registry = {
      toolsFor: jest.fn().mockResolvedValue(new TenantToolset([ESCALATE])),
    } as unknown as AiToolHandlerRegistryService;
    stored = [saved('Hola', '¡Hola! ¿En qué te ayudo?')];
    exchanges = {
      append: jest.fn(async (exchange: NewBotTestExchange) => ({ id: 'new', ...exchange })),
      list: jest.fn(async (_t: string, _u: string, limit: number) => stored.slice(-limit)),
      clear: jest.fn(),
      keepLatest: jest.fn(),
    };
    findById = jest.fn().mockResolvedValue({ id: 'tenant_1' });
    useCase = new TestBotUseCase(
      { run } as unknown as BotTurnService,
      registry,
      exchanges,
      { findById } as unknown as TenantRepositoryPort,
      () => NOW,
    );
  });

  const execute = (systemPrompt = 'Sos el bot de Acme.', message = '¿Hacen envíos?') =>
    useCase.execute({ tenantId: 'tenant_1', userId: 'user_1', systemPrompt, message });

  it('builds the history from the saved chat: each message, then its reply', async () => {
    await execute('');

    expect(exchanges.list).toHaveBeenCalledWith('tenant_1', 'user_1', expect.any(Number));
    expect(run).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: 'tenant_1',
        systemPrompt: '',
        history: [
          { role: 'USER', content: 'Hola' },
          { role: 'ASSISTANT', content: '¡Hola! ¿En qué te ayudo?' },
          { role: 'USER', content: '¿Hacen envíos?' },
        ],
        tools: [ESCALATE.definition],
        recordEngineErrors: false,
      }),
    );
  });

  it('skips the reply of an exchange where the bot did not answer', async () => {
    stored = [saved('x', null)];

    await execute();

    const [input] = run.mock.calls[0] as [{ history: unknown[] }];
    expect(input.history).toEqual([
      { role: 'USER', content: 'x' },
      { role: 'USER', content: '¿Hacen envíos?' },
    ]);
  });

  it('sees the last 19 saved turns plus the new message', async () => {
    stored = Array.from({ length: 15 }, (_, index) => saved(`pregunta ${index}`, `respuesta ${index}`, index));

    await execute(undefined, 'el último');

    const [input] = run.mock.calls[0] as [{ history: { role: string; content: string }[] }];
    expect(input.history).toHaveLength(20);
    expect(input.history[0]).toEqual({ role: 'ASSISTANT', content: 'respuesta 5' });
    expect(input.history.at(-1)).toEqual({ role: 'USER', content: 'el último' });
  });

  it('saves the exchange with its prompt, reply, outcome and actions, and returns it', async () => {
    const result = await execute();

    const expected = {
      tenantId: 'tenant_1',
      userId: 'user_1',
      systemPrompt: 'Sos el bot de Acme.',
      message: '¿Hacen envíos?',
      reply: 'Sí, enviamos a todo el país.',
      outcome: 'REPLIED',
      actions: [],
      at: NOW,
    };
    expect(exchanges.append).toHaveBeenCalledWith(expected);
    expect(result).toEqual({ id: 'new', ...expected });
  });

  it('says it would hand off when the bot asked for a person, keeping its text and never running the tool', async () => {
    run.mockImplementation(async (input: { executeTool: (call: object) => Promise<unknown> }) => {
      await input.executeTool({
        id: 'c1',
        name: 'escalate_to_human',
        arguments: { reason: 'quiere hablar con alguien' },
      });
      return { decision: { type: 'MESSAGE', content: 'Te paso con alguien.' }, toolResults: [], loopExceeded: false };
    });

    const result = await execute();

    expect(ESCALATE.execute).not.toHaveBeenCalled();
    expect(result).toMatchObject({
      reply: 'Te paso con alguien.',
      outcome: 'WOULD_HAND_OFF',
      actions: [
        {
          tool: 'escalate_to_human',
          arguments: { reason: 'quiere hablar con alguien' },
          simulated: true,
          succeeded: true,
        },
      ],
    });
  });

  it('reports an engine failure without the raw provider error', async () => {
    run.mockRejectedValue(new AIEngineError('HTTP 401 Incorrect API key sk-123', false));

    const error = (await execute().catch((caught: unknown) => caught)) as BotTestFailedError;

    expect(error).toBeInstanceOf(BotTestFailedError);
    expect(error.message).toBe('No pudimos probar el bot: revisá la configuración del motor de IA de la empresa.');
  });

  it('saves nothing when the engine fails', async () => {
    run.mockRejectedValue(new AIEngineError('timeout', true));

    await expect(execute()).rejects.toBeInstanceOf(BotTestFailedError);

    expect(exchanges.append).not.toHaveBeenCalled();
  });

  it('says the company does not exist before calling the engine', async () => {
    findById.mockResolvedValue(null);

    await expect(execute()).rejects.toBeInstanceOf(TenantNotFoundError);
    expect(run).not.toHaveBeenCalled();
  });

  it('reads enough saved exchanges to fill 19 turns even when some had no reply', async () => {
    await execute();

    expect(exchanges.list).toHaveBeenCalledWith('tenant_1', 'user_1', 19);
  });

  it('saves an empty reply as no reply', async () => {
    run.mockResolvedValue({ decision: { type: 'MESSAGE', content: '   ' }, toolResults: [], loopExceeded: false });

    const result = await execute();

    expect(result).toMatchObject({ reply: null, outcome: 'NO_ACTION' });
  });

  it('answers even when trimming the old exchanges fails', async () => {
    exchanges.keepLatest.mockRejectedValue(new Error('db down'));

    await expect(execute()).resolves.toMatchObject({ id: 'new', reply: 'Sí, enviamos a todo el país.' });
  });

  it('keeps only the latest 100 exchanges of the chat', async () => {
    await execute();

    expect(exchanges.keepLatest).toHaveBeenCalledWith('tenant_1', 'user_1', 100);
  });
});
