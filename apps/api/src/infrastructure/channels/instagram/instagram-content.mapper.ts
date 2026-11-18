import type { MessageContent } from '../../../domain';
import type { InstagramMessagingEvent } from './instagram-webhook-payload.type';

const ATTACHMENT_TYPE_MAP: Readonly<Record<string, 'IMAGE' | 'AUDIO' | 'VIDEO' | 'DOCUMENT'>> = {
  image: 'IMAGE',
  audio: 'AUDIO',
  video: 'VIDEO',
  file: 'DOCUMENT',
};

export function toDomainMessageContent(event: InstagramMessagingEvent): MessageContent {
  const message = event.message;
  if (!message) {
    return { type: 'UNSUPPORTED', rawType: 'unknown' };
  }

  if (message.text) {
    return { type: 'TEXT', text: message.text };
  }

  const attachment = message.attachments?.[0];
  if (attachment?.payload?.url) {
    const mappedType = ATTACHMENT_TYPE_MAP[attachment.type];
    if (mappedType) {
      return { type: mappedType, mediaUrl: attachment.payload.url, mimeType: 'application/octet-stream' };
    }
  }

  return { type: 'UNSUPPORTED', rawType: attachment?.type ?? 'unknown' };
}
