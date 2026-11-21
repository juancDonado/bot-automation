import {
  APIConnectionError,
  AuthenticationError,
  NotFoundError,
  PaymentRequiredError,
  RateLimitError,
} from '@anthropic-ai/sdk';
import { AIEngineError } from '../../../domain';
import { toAIEngineErrorFromAnthropic } from './anthropic-error.util';

const headers = new Headers();

describe('toAIEngineErrorFromAnthropic', () => {
  it.each([
    ['a rejected key', new AuthenticationError(401, {}, 'invalid x-api-key', headers)],
    ['an unknown model', new NotFoundError(404, {}, 'model: claude-x', headers)],
    ['an account without credit', new PaymentRequiredError(402, {}, 'credit balance too low', headers)],
  ])('does not retry %s', (_label, error) => {
    const converted = toAIEngineErrorFromAnthropic(error);

    expect(converted).toBeInstanceOf(AIEngineError);
    expect(converted).toMatchObject({ retryable: false });
  });

  it('retries when rate limited', () => {
    expect(toAIEngineErrorFromAnthropic(new RateLimitError(429, {}, 'slow down', headers))).toMatchObject({
      retryable: true,
    });
  });

  it('retries a network failure', () => {
    expect(toAIEngineErrorFromAnthropic(new APIConnectionError({ message: 'ECONNRESET' }))).toMatchObject({
      retryable: true,
    });
  });

  it('leaves an engine error as it is', () => {
    const error = new AIEngineError('unsafe url', false);

    expect(toAIEngineErrorFromAnthropic(error)).toBe(error);
  });
});
