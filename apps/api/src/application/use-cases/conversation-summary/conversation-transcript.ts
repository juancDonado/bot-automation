import { randomUUID } from 'node:crypto';
import {
  type ConversationDetail,
  type ConversationTimelineItem,
  type ConversationTurn,
  MessageDirection,
  messagePreview,
  type NormalizedMessage,
} from '../../../domain';

export type MessageItem = Extract<ConversationTimelineItem, { kind: 'message' }>;

/**
 * The last `limit` messages (and what the bot did since the first of them) as ONE user turn
 * holding a labelled transcript: sent as real chat turns, models tend to answer the customer
 * instead of doing what was asked, some servers reject mid-history system turns, and Anthropic
 * drops trailing assistant turns. `closing` is appended as the last line (the actual request).
 */
export function transcriptTurns(
  timeline: readonly ConversationTimelineItem[],
  messages: readonly MessageItem[],
  limit: number,
  closing?: string,
): ConversationTurn[] {
  const shown = messages.slice(-limit);
  const from = shown[0]?.at ?? new Date(0);
  const lines = timeline
    .filter((item) => item.at >= from && (item.kind === 'tool' || shown.includes(item as MessageItem)))
    .map((item) => {
      if (item.kind === 'tool') return `Acción del bot: ${item.toolName} (${item.succeeded ? 'ok' : 'falló'})`;
      const message = item as MessageItem;
      const text = messagePreview(message.content);
      if (message.direction === MessageDirection.INBOUND) return `Cliente: ${text}`;
      return message.sentBy ? `${message.sentBy.name} (equipo): ${text}` : `Bot: ${text}`;
    });
  if (closing) lines.push('', closing);
  return [{ role: 'USER', content: lines.join('\n') }];
}

/** `decide` needs the message being answered: the customer's last one stands in for it. */
export function standInIncoming(
  tenantId: string,
  detail: ConversationDetail,
  last: MessageItem,
  purpose: string,
): NormalizedMessage {
  return {
    id: randomUUID(),
    tenantId,
    channel: detail.summary.channel,
    externalConversationId: detail.summary.contact.externalId,
    externalMessageId: `${purpose}:${last.id}`,
    sender: { externalId: detail.summary.contact.externalId },
    direction: MessageDirection.INBOUND,
    content: last.content,
    timestamp: last.at,
  };
}
