import {
  AiProvider,
  Tenant,
  type StoredTenantAiConfig,
  type TenantAiConfigRepositoryPort,
  type TenantAiConfigUpsert,
  type TenantRepositoryPort,
} from '../../../domain';
import { AiEngineConfigInvalidError } from '../../errors/application.error';
import type { AiEngineResolver } from '../../services/ai-engine-resolver.service';
import { SaveAiEngineUseCase } from './save-ai-engine.use-case';

const TENANT_ID = 't1';

/** In-memory repository with the same "absent key keeps the stored one" rule. */
class InMemoryAiConfigs implements TenantAiConfigRepositoryPort {
  stored: StoredTenantAiConfig | null = null;
  removed = false;

  find(): Promise<StoredTenantAiConfig | null> {
    return Promise.resolve(this.stored);
  }

  upsert(tenantId: string, input: TenantAiConfigUpsert): Promise<StoredTenantAiConfig> {
    this.stored = {
      tenantId,
      provider: input.provider,
      model: input.model,
      baseUrl: input.baseUrl,
      apiKey: input.apiKey !== undefined ? input.apiKey : (this.stored?.apiKey ?? null),
      lastError: null,
      updatedAt: new Date(),
    };
    return Promise.resolve(this.stored);
  }

  remove(): Promise<void> {
    this.stored = null;
    this.removed = true;
    return Promise.resolve();
  }

  recordError(): Promise<void> {
    return Promise.resolve();
  }
}

describe('SaveAiEngineUseCase', () => {
  let configs: InMemoryAiConfigs;
  let invalidate: jest.Mock;
  let allowed: jest.Mock<Promise<boolean>, [string]>;
  let useCase: SaveAiEngineUseCase;

  beforeEach(() => {
    configs = new InMemoryAiConfigs();
    invalidate = jest.fn();
    allowed = jest.fn().mockResolvedValue(true);
    const tenants: TenantRepositoryPort = {
      findById: jest
        .fn()
        .mockResolvedValue(Tenant.create({ id: TENANT_ID, name: 'Acme', isActive: true, createdAt: new Date() })),
      findChannelContext: jest.fn(),
    };
    useCase = new SaveAiEngineUseCase(
      tenants,
      configs,
      { isAllowed: allowed },
      { invalidate } as unknown as AiEngineResolver,
      'gpt-4o-mini',
    );
  });

  const fieldOf = async (promise: Promise<unknown>): Promise<string> => {
    const error = await promise.then(
      () => null,
      (rejection: unknown) => rejection,
    );
    expect(error).toBeInstanceOf(AiEngineConfigInvalidError);
    return (error as AiEngineConfigInvalidError).field;
  };

  it('asks for the key of a hosted provider the first time', async () => {
    expect(
      await fieldOf(useCase.execute(TENANT_ID, { provider: AiProvider.ANTHROPIC, model: 'claude-haiku-5-5' })),
    ).toBe('apiKey');
  });

  it("never reuses one provider's key for another", async () => {
    await useCase.execute(TENANT_ID, { provider: AiProvider.OPENAI, model: 'gpt-4o-mini', apiKey: 'sk-openai-1234' });

    expect(
      await fieldOf(useCase.execute(TENANT_ID, { provider: AiProvider.ANTHROPIC, model: 'claude-haiku-5-5' })),
    ).toBe('apiKey');
  });

  it('keeps the stored key when it is left empty for the same provider, and shows it masked', async () => {
    await useCase.execute(TENANT_ID, { provider: AiProvider.OPENAI, model: 'gpt-4o-mini', apiKey: 'sk-openai-1234' });

    const view = await useCase.execute(TENANT_ID, { provider: AiProvider.OPENAI, model: 'gpt-4.1-mini', apiKey: '' });

    expect(configs.stored?.apiKey).toBe('sk-openai-1234');
    expect(view.apiKeyMasked).toMatch(/1234$/);
    expect(view.apiKeyMasked).not.toContain('sk-openai');
  });

  it('asks for the URL of an Ollama server', async () => {
    expect(await fieldOf(useCase.execute(TENANT_ID, { provider: AiProvider.OLLAMA, model: 'llama3.1' }))).toBe(
      'baseUrl',
    );
  });

  it('rejects a URL for a provider with a fixed one', async () => {
    expect(
      await fieldOf(
        useCase.execute(TENANT_ID, {
          provider: AiProvider.GEMINI,
          model: 'gemini-2.0-flash',
          apiKey: 'k',
          baseUrl: 'https://x.example.com',
        }),
      ),
    ).toBe('baseUrl');
  });

  it('rejects a URL that points at the internal network', async () => {
    allowed.mockResolvedValue(false);

    expect(
      await fieldOf(
        useCase.execute(TENANT_ID, {
          provider: AiProvider.OLLAMA,
          model: 'llama3.1',
          baseUrl: 'https://interno.miempresa.com/v1',
        }),
      ),
    ).toBe('baseUrl');
    expect(allowed).toHaveBeenCalledWith('https://interno.miempresa.com/v1');
  });

  it('asks for a model', async () => {
    expect(await fieldOf(useCase.execute(TENANT_ID, { provider: AiProvider.OPENAI, model: ' ', apiKey: 'k' }))).toBe(
      'model',
    );
  });

  it('goes back to the platform engine and drops the cached client', async () => {
    await useCase.execute(TENANT_ID, { provider: AiProvider.OPENAI, model: 'gpt-4o-mini', apiKey: 'sk-openai-1234' });

    const view = await useCase.execute(TENANT_ID, { provider: 'PLATFORM' });

    expect(configs.removed).toBe(true);
    expect(invalidate).toHaveBeenCalledWith(TENANT_ID);
    expect(view).toEqual({
      provider: 'PLATFORM',
      model: 'gpt-4o-mini',
      baseUrl: null,
      apiKeyMasked: null,
      lastError: null,
    });
  });

  it("never sends a self-hosted server's key to a different URL", async () => {
    await useCase.execute(TENANT_ID, {
      provider: AiProvider.OPENAI_COMPATIBLE,
      model: 'm',
      baseUrl: 'https://llm-a.example.com/v1',
      apiKey: 'key-for-a',
    });

    await useCase.execute(TENANT_ID, {
      provider: AiProvider.OPENAI_COMPATIBLE,
      model: 'm',
      baseUrl: 'https://llm-b.example.com/v1',
    });

    expect(configs.stored?.apiKey).toBeNull();
  });

  it('keeps the key of a self-hosted server whose URL did not change', async () => {
    const server = { provider: AiProvider.OLLAMA, model: 'llama3.1', baseUrl: 'https://ollama.example.com/v1' };
    await useCase.execute(TENANT_ID, { ...server, apiKey: 'ollama-key' });

    await useCase.execute(TENANT_ID, { ...server, model: 'qwen2.5' });

    expect(configs.stored?.apiKey).toBe('ollama-key');
  });
});
