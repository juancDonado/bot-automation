import {
  AI_PROVIDER_BASE_URL,
  AiProvider,
  providerFamily,
  providerNeedsApiKey,
  providerNeedsBaseUrl,
} from './ai-provider';

describe('AI providers', () => {
  it('asks for a base URL only for Ollama and other OpenAI-compatible servers', () => {
    expect(providerNeedsBaseUrl(AiProvider.OLLAMA)).toBe(true);
    expect(providerNeedsBaseUrl(AiProvider.OPENAI_COMPATIBLE)).toBe(true);
    expect(providerNeedsBaseUrl(AiProvider.ANTHROPIC)).toBe(false);
    expect(providerNeedsBaseUrl(AiProvider.GEMINI)).toBe(false);
  });

  it('asks for an API key for every hosted provider', () => {
    expect(providerNeedsApiKey(AiProvider.OLLAMA)).toBe(false);
    expect(providerNeedsApiKey(AiProvider.OPENAI_COMPATIBLE)).toBe(false);
    expect(providerNeedsApiKey(AiProvider.ANTHROPIC)).toBe(true);
    expect(providerNeedsApiKey(AiProvider.GROQ)).toBe(true);
  });

  it('talks to Claude natively and to everything else through the OpenAI-compatible API', () => {
    expect(providerFamily(AiProvider.ANTHROPIC)).toBe('anthropic');
    expect(providerFamily(AiProvider.GEMINI)).toBe('openai-compatible');
    expect(providerFamily(AiProvider.OLLAMA)).toBe('openai-compatible');
  });

  it('knows the fixed URL of each hosted OpenAI-compatible provider', () => {
    expect(AI_PROVIDER_BASE_URL[AiProvider.GEMINI]).toBe('https://generativelanguage.googleapis.com/v1beta/openai/');
    expect(AI_PROVIDER_BASE_URL[AiProvider.OPENAI]).toBe('https://api.openai.com/v1');
    expect(AI_PROVIDER_BASE_URL[AiProvider.GROQ]).toBe('https://api.groq.com/openai/v1');
    expect(AI_PROVIDER_BASE_URL[AiProvider.OPENROUTER]).toBe('https://openrouter.ai/api/v1');
    expect(AI_PROVIDER_BASE_URL[AiProvider.ANTHROPIC]).toBeUndefined();
  });
});
