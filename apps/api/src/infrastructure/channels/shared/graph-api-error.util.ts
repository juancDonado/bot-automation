import { ChannelDeliveryError } from '../../../domain';
import { isRetryableHttpStatus } from '../../shared/http-status.util';

/**
 * Statuses worth retrying on a Graph API send: see isRetryableHttpStatus.
 * Typical non-retryable 4xx here: invalid/expired token, bad parameters,
 * recipient outside the 24h window.
 */
export function isRetryableGraphApiStatus(status: number): boolean {
  return isRetryableHttpStatus(status);
}

/** Builds the ChannelDeliveryError for a non-2xx Meta Graph API send response. */
export async function graphApiSendError(channelLabel: string, response: Response): Promise<ChannelDeliveryError> {
  const errorBody = await response.text();
  return new ChannelDeliveryError(
    `${channelLabel} send failed: HTTP ${response.status} — ${errorBody}`,
    isRetryableGraphApiStatus(response.status),
  );
}
