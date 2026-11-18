/**
 * Thrown by AIEnginePort.decide when the AI provider rejects or fails a
 * request. `retryable` tells the caller whether trying again can succeed
 * (provider outage, rate limit, network failure) or not (invalid API key,
 * unknown model, bad request): retrying the latter only delays the alert that
 * someone has to fix the configuration.
 */
export class AIEngineError extends Error {
  constructor(
    message: string,
    readonly retryable: boolean,
  ) {
    super(message);
    this.name = 'AIEngineError';
  }
}
