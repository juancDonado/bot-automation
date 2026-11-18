import { APIConnectionError, APIConnectionTimeoutError, APIError } from 'openai';
import { AIEngineError } from '../../../domain';
import { toAIEngineError } from './openai-error.util';

function apiError(status: number): APIError {
  return APIError.generate(status, { message: `provider says ${status}` }, undefined, {});
}

describe('toAIEngineError', () => {
  it.each([400, 401, 403, 404, 422])('marks HTTP %i (configuration or request error) as not retryable', (status) => {
    const error = toAIEngineError(apiError(status));

    expect(error).toBeInstanceOf(AIEngineError);
    expect((error as AIEngineError).retryable).toBe(false);
    expect((error as AIEngineError).message).toContain(`HTTP ${status}`);
  });

  it.each([408, 429, 500, 503])('marks HTTP %i (outage, timeout, rate limit) as retryable', (status) => {
    const error = toAIEngineError(apiError(status));

    expect(error).toBeInstanceOf(AIEngineError);
    expect((error as AIEngineError).retryable).toBe(true);
  });

  it('marks a connection failure or timeout (no HTTP status) as retryable', () => {
    for (const original of [new APIConnectionError({ message: 'fetch failed' }), new APIConnectionTimeoutError()]) {
      const error = toAIEngineError(original);

      expect(error).toBeInstanceOf(AIEngineError);
      expect((error as AIEngineError).retryable).toBe(true);
    }
  });

  it('returns errors that are not from the provider unchanged', () => {
    const original = new TypeError('boom');

    expect(toAIEngineError(original)).toBe(original);
  });
});
