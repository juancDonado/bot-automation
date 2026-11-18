import { randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import type {
  ChannelAdapterPort,
  ChannelType,
  NormalizedMessage,
  OutboundMessage,
  SendMessageResult,
  TenantChannelContext,
} from '../../../domain';

/**
 * Wraps a real channel adapter and fakes only the outbound send, so the full
 * pipeline (real webhook signature + payload normalization, queue, AI, tools,
 * persistence) runs locally without Meta credentials and without failing
 * jobs on every reply. Enabled with CHANNEL_OUTBOUND_MODE=mock.
 */
export class MockOutboundChannelAdapter implements ChannelAdapterPort {
  private readonly logger = new Logger(MockOutboundChannelAdapter.name);

  constructor(private readonly inner: ChannelAdapterPort) {}

  get channel(): ChannelType {
    return this.inner.channel;
  }

  verifyWebhookSignature(rawBody: string, signatureHeader: string, context: TenantChannelContext): boolean {
    return this.inner.verifyWebhookSignature(rawBody, signatureHeader, context);
  }

  normalizeInbound(rawPayload: unknown, context: TenantChannelContext): Promise<readonly NormalizedMessage[]> {
    return this.inner.normalizeInbound(rawPayload, context);
  }

  sendOutbound(message: OutboundMessage, _context: TenantChannelContext): Promise<SendMessageResult> {
    const text = message.content.type === 'TEXT' ? message.content.text : `[${message.content.type}]`;
    this.logger.log(
      `[MOCK SEND] ${message.channel} tenant=${message.tenantId} to=${message.recipient.externalId}: "${text}"`,
    );
    return Promise.resolve({ externalMessageId: `mock.${randomUUID()}`, sentAt: new Date() });
  }
}
