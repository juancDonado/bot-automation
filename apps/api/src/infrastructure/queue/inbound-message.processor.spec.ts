import { UnrecoverableError } from 'bullmq';
import { AIEngineError, ChannelDeliveryError } from '../../domain';
import { toQueueError } from './inbound-message.processor';

describe('toQueueError', () => {
  it('turns a non-retryable channel rejection into an UnrecoverableError (no more attempts)', () => {
    const error = toQueueError(new ChannelDeliveryError('WhatsApp send failed: HTTP 401', false));

    expect(error).toBeInstanceOf(UnrecoverableError);
    expect((error as UnrecoverableError).message).toBe('WhatsApp send failed: HTTP 401');
  });

  it('keeps a retryable channel rejection as is, so BullMQ retries it', () => {
    const original = new ChannelDeliveryError('WhatsApp send failed: HTTP 503', true);

    expect(toQueueError(original)).toBe(original);
  });

  it('turns a non-retryable AI provider rejection into an UnrecoverableError', () => {
    const error = toQueueError(new AIEngineError('AI provider request failed: HTTP 404', false));

    expect(error).toBeInstanceOf(UnrecoverableError);
    expect((error as UnrecoverableError).message).toBe('AI provider request failed: HTTP 404');
  });

  it('keeps a retryable AI provider failure as is, so BullMQ retries it', () => {
    const original = new AIEngineError('AI provider request failed: HTTP 429', true);

    expect(toQueueError(original)).toBe(original);
  });

  it('keeps any other failure (database, network) retryable', () => {
    const original = new TypeError('fetch failed');

    expect(toQueueError(original)).toBe(original);
  });
});
