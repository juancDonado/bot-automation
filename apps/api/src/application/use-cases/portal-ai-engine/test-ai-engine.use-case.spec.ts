import { AIEngineError, type AIDecisionResult, type AIEnginePort } from '../../../domain';
import type { AiEngineResolver } from '../../services/ai-engine-resolver.service';
import { TestAiEngineUseCase } from './test-ai-engine.use-case';

function useCaseAnswering(decide: AIEnginePort['decide']): TestAiEngineUseCase {
  const resolver = { resolve: jest.fn().mockResolvedValue({ decide }) };
  return new TestAiEngineUseCase(resolver as unknown as AiEngineResolver);
}

describe('TestAiEngineUseCase', () => {
  it('reports a model that calls the ping tool as one that supports tools', async () => {
    const result = await useCaseAnswering(() =>
      Promise.resolve<AIDecisionResult>({
        type: 'TOOL_CALL',
        toolCalls: [{ id: 'c1', name: 'ping', arguments: {} }],
      }),
    ).execute('t1');

    expect(result).toMatchObject({ ok: true, supportsTools: true });
  });

  it('reports a model that only answers with text as connected but without tools', async () => {
    const result = await useCaseAnswering(() =>
      Promise.resolve<AIDecisionResult>({ type: 'MESSAGE', content: 'pong' }),
    ).execute('t1');

    expect(result).toMatchObject({ ok: true, supportsTools: false });
  });

  it('reports the provider failure without the credential', async () => {
    const result = await useCaseAnswering(() =>
      Promise.reject(new AIEngineError('401 invalid key sk-ant-secret123', false)),
    ).execute('t1');

    expect(result.ok).toBe(false);
    expect(result).toMatchObject({ reason: expect.not.stringContaining('sk-ant-secret123') as unknown });
  });
});
