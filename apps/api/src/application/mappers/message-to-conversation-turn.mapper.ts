import type { ConversationTurn, MessageContent, NormalizedMessage } from '../../domain';
import { MessageDirection } from '../../domain';
import { assertNever } from '../util/assert-never';

export function toConversationTurn(message: NormalizedMessage): ConversationTurn {
  return {
    role: message.direction === MessageDirection.INBOUND ? 'USER' : 'ASSISTANT',
    content: extractTextContent(message.content),
  };
}

function extractTextContent(content: MessageContent): string {
  switch (content.type) {
    case 'TEXT':
      return content.text;
    case 'IMAGE':
    case 'AUDIO':
    case 'VIDEO':
    case 'DOCUMENT':
      return content.caption ?? `[${content.type.toLowerCase()} attachment]`;
    case 'LOCATION':
      return content.label ?? `[location: ${content.latitude}, ${content.longitude}]`;
    case 'INTERACTIVE':
      return content.title;
    case 'TEMPLATE':
      return content.text;
    case 'UNSUPPORTED':
      return `[unsupported message: ${content.rawType}]`;
    default:
      return assertNever(content);
  }
}
