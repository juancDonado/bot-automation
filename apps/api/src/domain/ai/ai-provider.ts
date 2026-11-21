/** LLM provider of a tenant's own AI engine. */
export enum AiProvider {
  OPENAI = 'OPENAI',
  ANTHROPIC = 'ANTHROPIC',
  GEMINI = 'GEMINI',
  GROQ = 'GROQ',
  OPENROUTER = 'OPENROUTER',
  OLLAMA = 'OLLAMA',
  OPENAI_COMPATIBLE = 'OPENAI_COMPATIBLE',
}

/** How the bot talks to a provider: Claude natively, everything else through the OpenAI-compatible API. */
export type AiProviderFamily = 'openai-compatible' | 'anthropic';

/** Fixed endpoint of each hosted OpenAI-compatible provider. Claude uses its SDK's own URL. */
export const AI_PROVIDER_BASE_URL: Readonly<Partial<Record<AiProvider, string>>> = {
  [AiProvider.OPENAI]: 'https://api.openai.com/v1',
  [AiProvider.GEMINI]: 'https://generativelanguage.googleapis.com/v1beta/openai/',
  [AiProvider.GROQ]: 'https://api.groq.com/openai/v1',
  [AiProvider.OPENROUTER]: 'https://openrouter.ai/api/v1',
};

/** Servers the tenant runs or picks itself: their URL is part of the configuration. */
const SELF_HOSTED: ReadonlySet<AiProvider> = new Set([AiProvider.OLLAMA, AiProvider.OPENAI_COMPATIBLE]);

export function providerNeedsBaseUrl(provider: AiProvider): boolean {
  return SELF_HOSTED.has(provider);
}

/** Hosted providers always need a key; a self-hosted server may run without one. */
export function providerNeedsApiKey(provider: AiProvider): boolean {
  return !SELF_HOSTED.has(provider);
}

export function providerFamily(provider: AiProvider): AiProviderFamily {
  return provider === AiProvider.ANTHROPIC ? 'anthropic' : 'openai-compatible';
}
