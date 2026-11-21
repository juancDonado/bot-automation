import type { AiEngineConnection } from '../ai/ai-engine-connection';
import type { AiProvider } from '../ai/ai-provider';

/** A tenant's own AI engine as stored, with its key decrypted. */
export interface StoredTenantAiConfig extends AiEngineConnection {
  readonly tenantId: string;
  /** Last non-retryable engine error, already sanitized. */
  readonly lastError: { readonly at: Date; readonly message: string } | null;
  readonly updatedAt: Date;
}

export interface TenantAiConfigUpsert {
  readonly provider: AiProvider;
  readonly model: string;
  readonly baseUrl: string | null;
  /** Absent keeps the stored key; null clears it. */
  readonly apiKey?: string | null;
}

export interface TenantAiConfigRepositoryPort {
  /** Null: the tenant uses the platform engine. */
  find(tenantId: string): Promise<StoredTenantAiConfig | null>;
  /** Creates or replaces the configuration; clears `lastError`. */
  upsert(tenantId: string, input: TenantAiConfigUpsert): Promise<StoredTenantAiConfig>;
  remove(tenantId: string): Promise<void>;
  recordError(tenantId: string, message: string): Promise<void>;
}
