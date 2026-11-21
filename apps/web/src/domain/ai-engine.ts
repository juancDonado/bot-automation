/** `PLATFORM`: the company uses the platform's AI; the rest are its own provider. */
export type AiProviderChoice =
  'PLATFORM' | 'OPENAI' | 'ANTHROPIC' | 'GEMINI' | 'GROQ' | 'OPENROUTER' | 'OLLAMA' | 'OPENAI_COMPATIBLE';

export const AI_PROVIDERS: readonly AiProviderChoice[] = [
  'PLATFORM',
  'OPENAI',
  'ANTHROPIC',
  'GEMINI',
  'GROQ',
  'OPENROUTER',
  'OLLAMA',
  'OPENAI_COMPATIBLE',
];

export const AI_PROVIDER_LABEL: Readonly<Record<AiProviderChoice, string>> = {
  PLATFORM: 'Plataforma',
  OPENAI: 'OpenAI',
  ANTHROPIC: 'Claude (Anthropic)',
  GEMINI: 'Gemini',
  GROQ: 'Groq',
  OPENROUTER: 'OpenRouter',
  OLLAMA: 'Ollama',
  OPENAI_COMPATIBLE: 'Otro compatible con OpenAI',
};

export const AI_MODEL_SUGGESTIONS: Readonly<Partial<Record<AiProviderChoice, readonly string[]>>> = {
  OPENAI: ['gpt-4o-mini'],
  ANTHROPIC: ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5'],
};

/** A company's AI engine as the API shows it: the key only masked. */
export interface AiEngineView {
  readonly provider: AiProviderChoice;
  readonly model: string;
  readonly baseUrl: string | null;
  readonly apiKeyMasked: string | null;
  readonly lastError: { readonly at: Date; readonly message: string } | null;
}

export type AiEngineSaveInput =
  | { readonly provider: 'PLATFORM' }
  | {
      readonly provider: Exclude<AiProviderChoice, 'PLATFORM'>;
      readonly model: string;
      readonly baseUrl?: string;
      readonly apiKey?: string;
    };

export type AiEngineTestResult =
  | { readonly ok: true; readonly supportsTools: boolean; readonly latencyMs: number }
  | { readonly ok: false; readonly reason: string };

/** What the form holds (all strings, as typed). */
export interface AiEngineForm {
  readonly provider: AiProviderChoice;
  readonly model: string;
  readonly baseUrl: string;
  readonly apiKey: string;
}

export type AiEngineField = 'model' | 'baseUrl' | 'apiKey';

const SELF_HOSTED: readonly AiProviderChoice[] = ['OLLAMA', 'OPENAI_COMPATIBLE'];

/** Mirror of the backend rule: only self-hosted servers take a URL. */
export function needsBaseUrl(provider: AiProviderChoice): boolean {
  return SELF_HOSTED.includes(provider);
}

/** Hosted providers always need a key; self-hosted servers may run without one. */
export function needsApiKey(provider: AiProviderChoice): boolean {
  return provider !== 'PLATFORM' && !SELF_HOSTED.includes(provider);
}

/** Whether the provider takes a key at all (optional for self-hosted servers). */
export function acceptsApiKey(provider: AiProviderChoice): boolean {
  return provider !== 'PLATFORM';
}

/**
 * Whether the saved key still belongs to what the form describes: same provider and, for a
 * self-hosted server, the same URL. A key is never sent to a different server.
 */
export function storedKeyApplies(current: AiEngineView, form: Pick<AiEngineForm, 'provider' | 'baseUrl'>): boolean {
  if (current.apiKeyMasked === null || current.provider !== form.provider) return false;
  return !needsBaseUrl(form.provider) || (current.baseUrl ?? '') === form.baseUrl.trim();
}

/**
 * The request to save, or the fields still missing. Same rules as the backend: an empty key
 * keeps the stored one, but never across providers (a key is never sent to another provider).
 */
export function buildAiEngineSave(
  current: AiEngineView,
  form: AiEngineForm,
): { ok: true; input: AiEngineSaveInput } | { ok: false; missing: AiEngineField[] } {
  if (form.provider === 'PLATFORM') return { ok: true, input: { provider: 'PLATFORM' } };

  const model = form.model.trim();
  const baseUrl = form.baseUrl.trim();
  const apiKey = form.apiKey.trim();
  const hasStoredKey = storedKeyApplies(current, form);

  const missing: AiEngineField[] = [];
  if (!model) missing.push('model');
  if (needsBaseUrl(form.provider) && !baseUrl) missing.push('baseUrl');
  if (needsApiKey(form.provider) && !apiKey && !hasStoredKey) missing.push('apiKey');
  if (missing.length > 0) return { ok: false, missing };

  return {
    ok: true,
    input: {
      provider: form.provider,
      model,
      ...(needsBaseUrl(form.provider) && { baseUrl }),
      ...(apiKey && { apiKey }),
    },
  };
}
