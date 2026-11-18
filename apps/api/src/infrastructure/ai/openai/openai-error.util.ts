import { APIError } from 'openai';
import { AIEngineError } from '../../../domain';
import { isRetryableHttpStatus } from '../../shared/http-status.util';

/**
 * Translates an OpenAI SDK failure into the domain AIEngineError. An HTTP
 * response with a non-retryable status (401 invalid key, 404 unknown model,
 * 400 bad request...) is permanent; one without a status (connection error,
 * timeout) is retried. Anything that is not an SDK API error is returned
 * unchanged.
 */
export function toAIEngineError(error: unknown): unknown {
  if (!(error instanceof APIError)) {
    return error;
  }
  // `instanceof` narrows to APIError<any>; the default generics type status as number | undefined.
  const { status } = error as APIError;
  if (status === undefined) {
    return new AIEngineError(`AI provider request failed: ${error.message}`, true);
  }
  return new AIEngineError(
    `AI provider request failed: HTTP ${status} — ${error.message}`,
    isRetryableHttpStatus(status),
  );
}
