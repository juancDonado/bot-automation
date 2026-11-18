/**
 * Thrown by ChannelAdapterPort.sendOutbound when the channel rejects a
 * message. `retryable` tells the caller whether trying again can succeed
 * (provider outage, rate limit) or not (invalid token, bad request, message
 * outside the channel's allowed window): retrying the latter only delays the
 * alert that someone has to fix the configuration.
 */
export class ChannelDeliveryError extends Error {
  constructor(
    message: string,
    readonly retryable: boolean,
  ) {
    super(message);
    this.name = 'ChannelDeliveryError';
  }
}
