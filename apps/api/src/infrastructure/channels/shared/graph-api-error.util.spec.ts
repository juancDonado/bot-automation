import { ChannelDeliveryError } from '../../../domain';
import { graphApiSendError, isRetryableGraphApiStatus } from './graph-api-error.util';

describe('isRetryableGraphApiStatus', () => {
  it.each([500, 502, 503, 504, 408, 429])('retries HTTP %i (provider failure, timeout or rate limit)', (status) => {
    expect(isRetryableGraphApiStatus(status)).toBe(true);
  });

  it.each([400, 401, 403, 404, 422])('does not retry HTTP %i (fails the same way every time)', (status) => {
    expect(isRetryableGraphApiStatus(status)).toBe(false);
  });
});

describe('graphApiSendError', () => {
  it('builds a non-retryable ChannelDeliveryError with Meta’s error body for an invalid token', async () => {
    const body = '{"error":{"message":"Invalid OAuth access token","type":"OAuthException","code":190}}';

    const error = await graphApiSendError('WhatsApp', new Response(body, { status: 401 }));

    expect(error).toBeInstanceOf(ChannelDeliveryError);
    expect(error.retryable).toBe(false);
    expect(error.message).toBe(`WhatsApp send failed: HTTP 401 — ${body}`);
  });

  it('marks a Graph API outage as retryable', async () => {
    const error = await graphApiSendError('Instagram', new Response('upstream error', { status: 503 }));

    expect(error.retryable).toBe(true);
  });
});
