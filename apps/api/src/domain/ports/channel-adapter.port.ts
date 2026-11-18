import type { ChannelType } from '../messaging/message-channel.enum';
import type { NormalizedMessage } from '../messaging/normalized-message.interface';
import type { OutboundMessage, SendMessageResult } from '../messaging/outbound-message.interface';
import type { TenantChannelContext } from '../tenant/tenant-channel-context.interface';

/**
 * Contract every messaging channel adapter (WhatsApp, Instagram, future
 * channels) must satisfy. Interface Segregation: infrastructure depends on
 * this single, narrow port instead of on Meta's SDK shape.
 */
export interface ChannelAdapterPort {
  readonly channel: ChannelType;

  verifyWebhookSignature(rawBody: string, signatureHeader: string, context: TenantChannelContext): boolean;

  normalizeInbound(rawPayload: unknown, context: TenantChannelContext): Promise<readonly NormalizedMessage[]>;

  sendOutbound(message: OutboundMessage, context: TenantChannelContext): Promise<SendMessageResult>;
}
