import {
  buildAiEngineSave,
  needsApiKey,
  needsBaseUrl,
  storedKeyApplies,
  type AiEngineForm,
  type AiEngineView,
} from './ai-engine';

const PLATFORM: AiEngineView = {
  provider: 'PLATFORM',
  model: 'gpt-4o-mini',
  baseUrl: null,
  apiKeyMasked: null,
  lastError: null,
};
const OPENAI_SAVED: AiEngineView = {
  provider: 'OPENAI',
  model: 'gpt-4o-mini',
  baseUrl: null,
  apiKeyMasked: '••••1234',
  lastError: null,
};

const form = (values: Partial<AiEngineForm>): AiEngineForm => ({
  provider: 'OPENAI',
  model: 'gpt-4o-mini',
  baseUrl: '',
  apiKey: '',
  ...values,
});

describe('AI engine providers', () => {
  it('asks for a base URL only for Ollama and other compatible servers', () => {
    expect(needsBaseUrl('OLLAMA')).toBe(true);
    expect(needsBaseUrl('OPENAI_COMPATIBLE')).toBe(true);
    expect(needsBaseUrl('ANTHROPIC')).toBe(false);
    expect(needsBaseUrl('PLATFORM')).toBe(false);
  });

  it('asks for a key for every hosted provider', () => {
    expect(needsApiKey('ANTHROPIC')).toBe(true);
    expect(needsApiKey('OLLAMA')).toBe(false);
    expect(needsApiKey('PLATFORM')).toBe(false);
  });
});

describe('buildAiEngineSave', () => {
  it('goes back to the platform engine with nothing else', () => {
    expect(buildAiEngineSave(OPENAI_SAVED, form({ provider: 'PLATFORM' }))).toEqual({
      ok: true,
      input: { provider: 'PLATFORM' },
    });
  });

  it('asks for the key of a hosted provider the first time', () => {
    expect(buildAiEngineSave(PLATFORM, form({ provider: 'ANTHROPIC', model: 'claude-haiku-5-5' }))).toEqual({
      ok: false,
      missing: ['apiKey'],
    });
  });

  it("never reuses one provider's key for another", () => {
    expect(buildAiEngineSave(OPENAI_SAVED, form({ provider: 'ANTHROPIC', model: 'claude-haiku-5-5' }))).toEqual({
      ok: false,
      missing: ['apiKey'],
    });
  });

  it('keeps the stored key of the same provider and does not send an empty one', () => {
    expect(buildAiEngineSave(OPENAI_SAVED, form({ model: 'gpt-4.1-mini' }))).toEqual({
      ok: true,
      input: { provider: 'OPENAI', model: 'gpt-4.1-mini' },
    });
  });

  it('asks for the URL and the model of an Ollama server', () => {
    expect(buildAiEngineSave(PLATFORM, form({ provider: 'OLLAMA', model: ' ' }))).toEqual({
      ok: false,
      missing: ['model', 'baseUrl'],
    });
  });

  it('sends the URL only for providers that use one', () => {
    expect(
      buildAiEngineSave(
        PLATFORM,
        form({ provider: 'OLLAMA', model: 'llama3.1', baseUrl: ' https://ollama.acme.com/v1 ' }),
      ),
    ).toEqual({ ok: true, input: { provider: 'OLLAMA', model: 'llama3.1', baseUrl: 'https://ollama.acme.com/v1' } });
    expect(
      buildAiEngineSave(PLATFORM, form({ provider: 'GEMINI', model: 'gemini-2.0-flash', apiKey: 'k', baseUrl: 'x' })),
    ).toEqual({ ok: true, input: { provider: 'GEMINI', model: 'gemini-2.0-flash', apiKey: 'k' } });
  });
});

describe('storedKeyApplies', () => {
  const ollama: AiEngineView = {
    provider: 'OPENAI_COMPATIBLE',
    model: 'm',
    baseUrl: 'https://llm-a.example.com/v1',
    apiKeyMasked: '••••a1b2',
    lastError: null,
  };

  it('only for the same server', () => {
    expect(
      storedKeyApplies(ollama, form({ provider: 'OPENAI_COMPATIBLE', baseUrl: 'https://llm-a.example.com/v1' })),
    ).toBe(true);
    expect(
      storedKeyApplies(ollama, form({ provider: 'OPENAI_COMPATIBLE', baseUrl: 'https://llm-b.example.com/v1' })),
    ).toBe(false);
    expect(storedKeyApplies(ollama, form({ provider: 'OLLAMA', baseUrl: 'https://llm-a.example.com/v1' }))).toBe(false);
    expect(storedKeyApplies(OPENAI_SAVED, form({ provider: 'OPENAI' }))).toBe(true);
  });
});
