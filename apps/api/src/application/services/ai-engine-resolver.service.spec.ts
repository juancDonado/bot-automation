import {
  AIEngineError,
  AiProvider,
  type AIDecisionInput,
  type AIEnginePort,
  type AiEngineFactoryPort,
  type StoredTenantAiConfig,
  type TenantAiConfigRepositoryPort,
} from '../../domain';
import { AiEngineResolver } from './ai-engine-resolver.service';

const TENANT_ID = 'tenant_1';

function storedConfig(updatedAt: Date): StoredTenantAiConfig {
  return {
    tenantId: TENANT_ID,
    provider: AiProvider.ANTHROPIC,
    model: 'claude-haiku-5-5',
    baseUrl: null,
    apiKey: 'sk-ant-secret',
    lastError: null,
    updatedAt,
  };
}

describe('AiEngineResolver', () => {
  let configs: jest.Mocked<TenantAiConfigRepositoryPort>;
  let factory: jest.Mocked<AiEngineFactoryPort>;
  let platformEngine: AIEnginePort;
  let tenantEngine: AIEnginePort;
  let resolver: AiEngineResolver;

  beforeEach(() => {
    configs = { find: jest.fn(), upsert: jest.fn(), remove: jest.fn(), recordError: jest.fn() };
    tenantEngine = { decide: jest.fn() };
    factory = { create: jest.fn().mockReturnValue(tenantEngine) };
    platformEngine = { decide: jest.fn() };
    resolver = new AiEngineResolver(configs, factory, platformEngine);
  });

  it('uses the platform engine for a tenant without its own configuration', async () => {
    configs.find.mockResolvedValue(null);

    await expect(resolver.resolve(TENANT_ID)).resolves.toBe(platformEngine);
    expect(factory.create).not.toHaveBeenCalled();
  });

  it("opens the tenant's own engine with its connection", async () => {
    configs.find.mockResolvedValue(storedConfig(new Date('2026-11-18T10:00:00Z')));

    const engine = await resolver.resolve(TENANT_ID);

    expect(factory.create).toHaveBeenCalledWith({
      provider: AiProvider.ANTHROPIC,
      model: 'claude-haiku-5-5',
      baseUrl: null,
      apiKey: 'sk-ant-secret',
    });
    expect(engine).not.toBe(platformEngine);
  });

  it('reuses the engine while the configuration does not change', async () => {
    configs.find.mockResolvedValue(storedConfig(new Date('2026-11-18T10:00:00Z')));

    await resolver.resolve(TENANT_ID);
    await resolver.resolve(TENANT_ID);

    expect(factory.create).toHaveBeenCalledTimes(1);
  });

  it('opens a new engine after the configuration is saved again', async () => {
    configs.find.mockResolvedValueOnce(storedConfig(new Date('2026-11-18T10:00:00Z')));
    configs.find.mockResolvedValueOnce(storedConfig(new Date('2026-11-18T11:00:00Z')));

    await resolver.resolve(TENANT_ID);
    await resolver.resolve(TENANT_ID);

    expect(factory.create).toHaveBeenCalledTimes(2);
  });

  it('goes back to the platform engine once the tenant removes its configuration', async () => {
    configs.find.mockResolvedValueOnce(storedConfig(new Date('2026-11-18T10:00:00Z')));
    configs.find.mockResolvedValueOnce(null);

    await resolver.resolve(TENANT_ID);
    await expect(resolver.resolve(TENANT_ID)).resolves.toBe(platformEngine);
  });

  it("records the tenant engine's rejected key as its last error", async () => {
    configs.find.mockResolvedValue(storedConfig(new Date('2026-11-18T10:00:00Z')));
    jest.mocked(tenantEngine.decide).mockRejectedValue(new AIEngineError('401 invalid x-api-key', false));

    const engine = await resolver.resolve(TENANT_ID);

    await expect(engine.decide({} as AIDecisionInput)).rejects.toThrow('401 invalid x-api-key');
    expect(configs.recordError).toHaveBeenCalledWith(TENANT_ID, '401 invalid x-api-key');
  });

  it('does not record the failure of a test turn as the engine error', async () => {
    configs.find.mockResolvedValue(storedConfig(new Date('2026-11-18T10:00:00Z')));
    jest.mocked(tenantEngine.decide).mockRejectedValue(new AIEngineError('400 context length exceeded', false));

    const engine = await resolver.resolve(TENANT_ID, { recordErrors: false });

    await expect(engine.decide({} as AIDecisionInput)).rejects.toThrow('400 context length exceeded');
    expect(configs.recordError).not.toHaveBeenCalled();
  });

  it('opens a new engine after invalidate, even with the same updatedAt', async () => {
    configs.find.mockResolvedValue(storedConfig(new Date('2026-11-18T10:00:00Z')));

    await resolver.resolve(TENANT_ID);
    resolver.invalidate(TENANT_ID);
    await resolver.resolve(TENANT_ID);

    expect(factory.create).toHaveBeenCalledTimes(2);
  });
});
