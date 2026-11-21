import { maskSecret, type AiProvider, type StoredTenantAiConfig } from '../../../domain';

/** `PLATFORM`: the tenant has no engine of its own and uses the one from the environment. */
export type AiEngineChoice = 'PLATFORM' | AiProvider;

/** What the portal shows of a tenant's AI engine: never the key itself. */
export interface AiEngineView {
  readonly provider: AiEngineChoice;
  readonly model: string;
  readonly baseUrl: string | null;
  readonly apiKeyMasked: string | null;
  /** Serialized as an ISO date by the HTTP layer. */
  readonly lastError: { readonly at: Date; readonly message: string } | null;
}

export function platformEngineView(platformModel: string): AiEngineView {
  return { provider: 'PLATFORM', model: platformModel, baseUrl: null, apiKeyMasked: null, lastError: null };
}

export function toAiEngineView(config: StoredTenantAiConfig): AiEngineView {
  return {
    provider: config.provider,
    model: config.model,
    baseUrl: config.baseUrl,
    apiKeyMasked: config.apiKey === null ? null : maskSecret(config.apiKey),
    lastError: config.lastError,
  };
}
