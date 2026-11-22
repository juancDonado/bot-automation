import type { AIToolHandlerPort } from '../../../domain';
import { AIEngineError } from '../../../domain';
import { BotTestFailedError } from '../../errors/application.error';
import { type AiToolHandlerRegistryService, TenantToolset } from '../../services/ai-tool-handler-registry.service';
import type { BotTurnService } from '../../services/bot-turn.service';
import { TestBotUseCase } from './test-bot.use-case';

const ESCALATE: AIToolHandlerPort = {
  definition: { name: 'escalate_to_human', description: 'deriva', parametersSchema: {} },
  execute: jest.fn(),
};

describe('TestBotUseCase', () => {
  let run: jest.Mock;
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
    useCase = new TestBotUseCase({ run } as unknown as BotTurnService, registry);
  });

  const execute = (systemPrompt = 'Sos el bot de Acme.') =>
    useCase.execute({
      tenantId: 'tenant_1',
      systemPrompt,
      history: [
        { from: 'customer', text: 'Hola' },
        { from: 'bot', text: '¡Hola! ¿En qué te ayudo?' },
      ],
      message: '¿Hacen envíos?',
    });

  it('runs the bot with the draft prompt, even an empty one, and the test history', async () => {
    await execute('');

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
      }),
    );
  });

  it('answers with the reply', async () => {
    await expect(execute()).resolves.toEqual({
      reply: 'Sí, enviamos a todo el país.',
      outcome: 'REPLIED',
      actions: [],
    });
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
    expect(result).toEqual({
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

  it('sees as much of the chat as the real bot: the last 19 turns plus the new message', async () => {
    const history = Array.from({ length: 30 }, (_, index) => ({
      from: index % 2 === 0 ? ('customer' as const) : ('bot' as const),
      text: `turno ${index}`,
    }));

    await useCase.execute({ tenantId: 'tenant_1', systemPrompt: 'x', history, message: 'el último' });

    const [input] = run.mock.calls[0] as [{ history: { role: string; content: string }[] }];
    expect(input.history).toHaveLength(20);
    expect(input.history[0]).toEqual({ role: 'ASSISTANT', content: 'turno 11' });
    expect(input.history.at(-1)).toEqual({ role: 'USER', content: 'el último' });
  });
});
