import type { AiProvider } from './ai-provider';

/** Everything needed to open a client against a tenant's AI engine. `apiKey` is already decrypted. */
export interface AiEngineConnection {
  readonly provider: AiProvider;
  readonly model: string;
  /** Only for self-hosted providers (see `providerNeedsBaseUrl`). */
  readonly baseUrl: string | null;
  readonly apiKey: string | null;
}
