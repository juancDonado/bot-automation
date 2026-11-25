import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import {
  ChannelType,
  type ChannelAdapterPort,
  MessageDirection,
  type NormalizedMessage,
  type OutboundMessage,
  type SendMessageResult,
  type TemplateMessageContent,
  type TenantChannelContext,
} from '../../../domain';
import { toWhatsAppText } from '../shared/chat-text-format.util';
import { GRAPH_API_BASE_URL } from '../shared/graph-api.constant';
import { graphApiSendError } from '../shared/graph-api-error.util';
import { verifyMetaSignature } from '../shared/meta-signature.util';
import { toDomainMessageContent } from './whatsapp-content.mapper';
import type { WhatsAppWebhookPayload } from './whatsapp-webhook-payload.type';

@Injectable()
export class WhatsAppChannelAdapter implements ChannelAdapterPort {
  readonly channel = ChannelType.WHATSAPP;

  verifyWebhookSignature(rawBody: string, signatureHeader: string, context: TenantChannelContext): boolean {
    return verifyMetaSignature(rawBody, signatureHeader, context.credentials.appSecret);
  }

  async normalizeInbound(rawPayload: unknown, context: TenantChannelContext): Promise<readonly NormalizedMessage[]> {
    const payload = rawPayload as WhatsAppWebhookPayload;
    const messages: NormalizedMessage[] = [];

    for (const entry of payload.entry ?? []) {
      for (const change of entry.changes ?? []) {
        const value = change.value;
        if (!value?.messages) {
          continue;
        }

        const displayNameByWaId = new Map(
          (value.contacts ?? []).map((contact) => [contact.wa_id, contact.profile?.name]),
        );

        for (const message of value.messages) {
          messages.push({
            id: randomUUID(),
            tenantId: context.tenantId,
            channel: ChannelType.WHATSAPP,
            externalConversationId: message.from,
            externalMessageId: message.id,
            sender: { externalId: message.from, displayName: displayNameByWaId.get(message.from) },
            direction: MessageDirection.INBOUND,
            content: await toDomainMessageContent(message, context),
            timestamp: new Date(Number(message.timestamp) * 1000),
          });
        }
      }
    }

    return messages;
  }

  async sendOutbound(message: OutboundMessage, context: TenantChannelContext): Promise<SendMessageResult> {
    const phoneNumberId = context.credentials.phoneNumberId;
    const response = await fetch(`${GRAPH_API_BASE_URL}/${phoneNumberId}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${context.credentials.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: message.recipient.externalId,
        ...this.toWhatsAppOutboundBody(message),
      }),
    });

    if (!response.ok) {
      throw await graphApiSendError('WhatsApp', response);
    }

    const body = (await response.json()) as { messages: readonly { id: string }[] };
    return { externalMessageId: body.messages[0]?.id ?? randomUUID(), sentAt: new Date() };
  }

  private toWhatsAppOutboundBody(message: OutboundMessage): Record<string, unknown> {
    switch (message.content.type) {
      case 'TEXT':
        return {
          type: 'text',
          text: { body: message.formatMarkdown ? toWhatsAppText(message.content.text) : message.content.text },
        };
      case 'IMAGE':
      case 'VIDEO':
      case 'AUDIO':
      case 'DOCUMENT': {
        const mediaType = message.content.type.toLowerCase();
        return { type: mediaType, [mediaType]: { link: message.content.mediaUrl, caption: message.content.caption } };
      }
      case 'LOCATION':
        return {
          type: 'location',
          location: {
            latitude: message.content.latitude,
            longitude: message.content.longitude,
            name: message.content.label,
          },
        };
      case 'TEMPLATE':
        return { type: 'template', template: toTemplatePayload(message.content) };
      default:
        return { type: 'text', text: { body: '' } };
    }
  }
}

/**
 * Meta's `template` object: numbered variables go in their order ({{1}}, {{2}}…); named ones
 * carry their `parameter_name`. A template without variables sends no components.
 */
function toTemplatePayload(content: TemplateMessageContent): Record<string, unknown> {
  const entries = Object.entries(content.parameters);
  const numbered = entries.every(([name]) => /^\d+$/.test(name));
  const parameters = numbered
    ? entries.sort(([a], [b]) => Number(a) - Number(b)).map(([, text]) => ({ type: 'text', text }))
    : entries.map(([name, text]) => ({ type: 'text', parameter_name: name, text }));
  return {
    name: content.name,
    language: { code: content.language },
    ...(parameters.length > 0 ? { components: [{ type: 'body', parameters }] } : {}),
  };
}
