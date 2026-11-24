import { AIEngineError, type AIDecisionInput, type TenantAiConfigRepositoryPort } from '../../domain';
import { ErrorRecordingEngine, sanitizeEngineError } from './error-recording-engine';

const INPUT = {} as AIDecisionInput;

describe('ErrorRecordingEngine', () => {
  let configs: jest.Mocked<TenantAiConfigRepositoryPort>;

  beforeEach(() => {
    configs = {
      find: jest.fn(),
      upsert: jest.fn(),
      remove: jest.fn(),
      recordError: jest.fn().mockResolvedValue(undefined),
    };
  });

  it("records a rejected key as the tenant's last error, without the key, and still fails the decision", async () => {
    const failure = new AIEngineError('401 invalid x-api-key sk-ant-abc123secret', false);
    const engine = new ErrorRecordingEngine({ decide: jest.fn().mockRejectedValue(failure) }, 'tenant_1', configs);

    await expect(engine.decide(INPUT)).rejects.toBe(failure);
    expect(configs.recordError).toHaveBeenCalledWith('tenant_1', expect.not.stringContaining('sk-ant-abc123secret'));
  });

  it('still fails with the engine error when recording it fails', async () => {
    const failure = new AIEngineError('401 invalid x-api-key', false);
    configs.recordError.mockRejectedValue(new Error('db down'));
    const engine = new ErrorRecordingEngine({ decide: jest.fn().mockRejectedValue(failure) }, 'tenant_1', configs);

    await expect(engine.decide(INPUT)).rejects.toBe(failure);
  });

  it('does not record a temporary failure that the worker retries', async () => {
    const engine = new ErrorRecordingEngine(
      { decide: jest.fn().mockRejectedValue(new AIEngineError('timeout', true)) },
      'tenant_1',
      configs,
    );

    await expect(engine.decide(INPUT)).rejects.toThrow('timeout');
    expect(configs.recordError).not.toHaveBeenCalled();
  });

  it('passes a decision through untouched', async () => {
    const engine = new ErrorRecordingEngine(
      { decide: jest.fn().mockResolvedValue({ type: 'MESSAGE', content: 'hola' }) },
      'tenant_1',
      configs,
    );

    await expect(engine.decide(INPUT)).resolves.toEqual({ type: 'MESSAGE', content: 'hola' });
  });
});

describe('sanitizeEngineError', () => {
  it.each([
    ['invalid key sk-proj-AbC123xyz', 'sk-proj-AbC123xyz'],
    ['invalid key sk-ant-api03-XyZ', 'sk-ant-api03-XyZ'],
    ['Authorization: Bearer abc.def.ghi rejected', 'abc.def.ghi'],
    ['cannot reach https://user:hunter2@ollama.example.com/v1', 'hunter2'],
    ['API key not valid: AIzaSyD-1a2b3c4d5e6f7g8h9i0j', 'AIzaSyD-1a2b3c4d5e6f7g8h9i0j'],
    ['Invalid API Key gsk_abc123DEF456ghi789', 'gsk_abc123DEF456ghi789'],
    ['request to https://api.example.com/v1?key=s3cr3t-value failed', 's3cr3t-value'],
  ])('hides the credential in "%s"', (message, secret) => {
    expect(sanitizeEngineError(message)).not.toContain(secret);
  });

  it('keeps the message short enough for the portal', () => {
    expect(sanitizeEngineError('x'.repeat(500))).toHaveLength(300);
  });
});
