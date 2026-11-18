import type { MessageContent, TenantChannelContext } from '../../../domain';
import { GRAPH_API_BASE_URL } from '../shared/graph-api.constant';
import type { WhatsAppInboundMessage } from './whatsapp-webhook-payload.type';

interface GraphMediaResponse {
  readonly url: string;
  readonly mime_type: string;
}

/** WhatsApp inbound media carries only a media id — the download URL is a separate, token-gated Graph API call. */
async function resolveMediaUrl(mediaId: string, accessToken: string): Promise<string> {
  const response = await fetch(`${GRAPH_API_BASE_URL}/${mediaId}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) {
    throw new Error(`Failed to resolve WhatsApp media ${mediaId}: HTTP ${response.status}`);
  }
  const body = (await response.json()) as GraphMediaResponse;
  return body.url;
}

export async function toDomainMessageContent(
  message: WhatsAppInboundMessage,
  context: TenantChannelContext,
): Promise<MessageContent> {
  switch (message.type) {
    case 'text':
      return { type: 'TEXT', text: message.text?.body ?? '' };

    case 'image':
      return message.image
        ? {
            type: 'IMAGE',
            mediaUrl: message.image.link ?? (await resolveMediaUrl(message.image.id!, context.credentials.accessToken)),
            mimeType: message.image.mime_type,
            caption: message.image.caption,
          }
        : { type: 'UNSUPPORTED', rawType: 'image' };

    case 'audio':
      return message.audio
        ? {
            type: 'AUDIO',
            mediaUrl: message.audio.link ?? (await resolveMediaUrl(message.audio.id!, context.credentials.accessToken)),
            mimeType: message.audio.mime_type,
          }
        : { type: 'UNSUPPORTED', rawType: 'audio' };

    case 'video':
      return message.video
        ? {
            type: 'VIDEO',
            mediaUrl: message.video.link ?? (await resolveMediaUrl(message.video.id!, context.credentials.accessToken)),
            mimeType: message.video.mime_type,
            caption: message.video.caption,
          }
        : { type: 'UNSUPPORTED', rawType: 'video' };

    case 'document':
      return message.document
        ? {
            type: 'DOCUMENT',
            mediaUrl:
              message.document.link ?? (await resolveMediaUrl(message.document.id!, context.credentials.accessToken)),
            mimeType: message.document.mime_type,
            caption: message.document.caption,
          }
        : { type: 'UNSUPPORTED', rawType: 'document' };

    case 'location':
      return message.location
        ? {
            type: 'LOCATION',
            latitude: message.location.latitude,
            longitude: message.location.longitude,
            label: message.location.name,
          }
        : { type: 'UNSUPPORTED', rawType: 'location' };

    case 'interactive': {
      const reply = message.interactive?.button_reply ?? message.interactive?.list_reply;
      return reply
        ? { type: 'INTERACTIVE', interactiveId: reply.id, title: reply.title }
        : { type: 'UNSUPPORTED', rawType: 'interactive' };
    }

    default:
      return { type: 'UNSUPPORTED', rawType: message.type };
  }
}
