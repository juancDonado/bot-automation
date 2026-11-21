import { APIConnectionError, APIError } from '@anthropic-ai/sdk';
import { AIEngineError } from '../../../domain';
import { isRetryableHttpStatus } from '../../shared/http-status.util';

/**
 * Same classification as the OpenAI-compatible engine: a rejected key, an unknown model or
 * an account without credit (4xx) needs the configuration fixed and is not retried;
 * rate limits, timeouts, 5xx and network failures are.
 */
export function toAIEngineErrorFromAnthropic(error: unknown): unknown {
  if (error instanceof APIConnectionError) {
    return new AIEngineError(`Claude request failed: ${error.message}`, true);
  }
  if (!(error instanceof APIError)) return error;
  // `instanceof` widens the generic status to any: narrow it again.
  const status: unknown = error.status;
  if (typeof status !== 'number') return error;
  return new AIEngineError(`Claude request failed: HTTP ${status} — ${error.message}`, isRetryableHttpStatus(status));
}
