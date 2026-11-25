import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import {
  ChannelDeliveryError,
  ChannelType,
  type ChannelAdapterPort,
  MessageDirection,
  type NormalizedMessage,
  type OutboundMessage,
  type SendMessageResult,
  type TenantChannelContext,
} from '../../../domain';
import { toPlainChatText } from '../shared/chat-text-format.util';
import { GRAPH_API_BASE_URL } from '../shared/graph-api.constant';
import { graphApiSendError } from '../shared/graph-api-error.util';
import { verifyMetaSignature } from '../shared/meta-signature.util';
import { toDomainMessageContent } from './instagram-content.mapper';
import type { InstagramWebhookPayload } from './instagram-webhook-payload.type';

@Injectable()
export class InstagramChannelAdapter implements ChannelAdapterPort {
  readonly channel = ChannelType.INSTAGRAM;

  verifyWebhookSignature(rawBody: string, signatureHeader: string, context: TenantChannelContext): boolean {
    return verifyMetaSignature(rawBody, signatureHeader, context.credentials.appSecret);
  }

  async normalizeInbound(rawPayload: unknown, context: TenantChannelContext): Promise<readonly NormalizedMessage[]> {
    const payload = rawPayload as InstagramWebhookPayload;
    const messages: NormalizedMessage[] = [];

    for (const entry of payload.entry ?? []) {
      for (const event of entry.messaging ?? []) {
        // Echoes are what the business sent: taking them as the customer's would make the bot answer itself.
        if (!event.message || event.message.is_echo) {
          continue;
        }

        messages.push({
          id: randomUUID(),
          tenantId: context.tenantId,
          channel: ChannelType.INSTAGRAM,
          externalConversationId: event.sender.id,
          externalMessageId: event.message.mid,
          sender: { externalId: event.sender.id },
          direction: MessageDirection.INBOUND,
          content: toDomainMessageContent(event),
          timestamp: new Date(event.timestamp),
        });
      }
    }

    return messages;
  }

  async sendOutbound(message: OutboundMessage, context: TenantChannelContext): Promise<SendMessageResult> {
    if (message.content.type === 'TEMPLATE') {
      // Message templates are a WhatsApp concept: retrying cannot make this work.
      throw new ChannelDeliveryError('Instagram has no message templates.', false);
    }
    const response = await fetch(
      `${GRAPH_API_BASE_URL}/me/messages?access_token=${encodeURIComponent(context.credentials.accessToken)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recipient: { id: message.recipient.externalId },
          message: this.toInstagramMessageBody(message),
        }),
      },
    );

    if (!response.ok) {
      throw await graphApiSendError('Instagram', response);
    }

    const body = (await response.json()) as { message_id: string };
    return { externalMessageId: body.message_id ?? randomUUID(), sentAt: new Date() };
  }

  private toInstagramMessageBody(message: OutboundMessage): Record<string, unknown> {
    switch (message.content.type) {
      case 'TEXT':
        return { text: message.formatMarkdown ? toPlainChatText(message.content.text) : message.content.text };
      case 'IMAGE':
      case 'VIDEO':
      case 'AUDIO':
      case 'DOCUMENT':
        return {
          attachment: {
            type: message.content.type.toLowerCase(),
            payload: { url: message.content.mediaUrl, is_reusable: true },
          },
        };
      default:
        return { text: '' };
    }
  }
}
