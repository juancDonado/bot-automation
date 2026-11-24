import {
  AIEngineError,
  type AIDecisionInput,
  type AIDecisionResult,
  type AIEnginePort,
  type TenantAiConfigRepositoryPort,
} from '../../domain';

const MAX_LENGTH = 300;
const MASK = '••••';

/** Provider error text is shown in the portal: strip anything that looks like a credential. */
export function sanitizeEngineError(message: string): string {
  return message
    .replace(/\bsk-[A-Za-z0-9_-]+/g, MASK)
    .replace(/\bAIza[A-Za-z0-9_-]+/g, MASK)
    .replace(/\bgsk_[A-Za-z0-9_-]+/g, MASK)
    .replace(/([?&](?:key|api_key|apikey|access_token)=)[^&\s]+/gi, `$1${MASK}`)
    .replace(/\bBearer\s+\S+/gi, `Bearer ${MASK}`)
    .replace(/\/\/[^/\s@]+:[^/\s@]+@/g, `//${MASK}@`)
    .slice(0, MAX_LENGTH);
}

/**
 * A tenant's own engine, decorated: a non-retryable failure (rejected key, unknown model,
 * no credit, unsafe URL) is recorded as the tenant's last error so the portal can show it.
 * The failure is rethrown unchanged — there is no fallback to the platform engine.
 */
export class ErrorRecordingEngine implements AIEnginePort {
  constructor(
    private readonly inner: AIEnginePort,
    private readonly tenantId: string,
    private readonly configs: TenantAiConfigRepositoryPort,
  ) {}

  async decide(input: AIDecisionInput): Promise<AIDecisionResult> {
    try {
      return await this.inner.decide(input);
    } catch (error) {
      if (error instanceof AIEngineError && !error.retryable) {
        // Best effort: failing to record it must not turn a final failure into a retried one.
        try {
          await this.configs.recordError(this.tenantId, sanitizeEngineError(error.message));
        } catch {
          // Ignored on purpose: the engine failure below is what matters.
        }
      }
      throw error;
    }
  }
}
