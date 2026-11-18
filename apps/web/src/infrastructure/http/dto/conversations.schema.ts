import { z } from 'zod';
import { ConversationStatus, messageText, type TimelineItem } from '@/domain/conversation';
import { channelSchema, isoDate } from './common.schema';

export const conversationSummarySchema = z.object({
  id: z.string(),
  channel: channelSchema,
  contact: z.object({ externalId: z.string(), displayName: z.string().nullable() }),
  status: z.nativeEnum(ConversationStatus),
  lastMessageAt: isoDate,
  lastMessagePreview: z.string().nullable(),
  hasLead: z.boolean(),
  hasHandoff: z.boolean(),
});

export const conversationPageSchema = z
  .object({ conversations: z.array(conversationSummarySchema), nextCursor: z.string().nullable() })
  .transform((page) => ({ items: page.conversations, nextCursor: page.nextCursor }));

const messageContentSchema = z.object({
  type: z.string(),
  text: z.string().optional(),
  caption: z.string().optional(),
  label: z.string().optional(),
  title: z.string().optional(),
});

const timelineItemSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('message'),
    id: z.string(),
    direction: z.enum(['INBOUND', 'OUTBOUND']),
    content: messageContentSchema,
    deliveryStatus: z.enum(['PENDING', 'SENT']),
    at: isoDate,
  }),
  z.object({
    kind: z.literal('tool'),
    toolName: z.string(),
    succeeded: z.boolean(),
    countedAsLead: z.boolean(),
    at: isoDate,
  }),
  z.object({ kind: z.literal('handoff'), at: isoDate }),
]);

function toTimelineItem(item: z.infer<typeof timelineItemSchema>): TimelineItem {
  if (item.kind !== 'message') return item;
  return {
    kind: 'message',
    id: item.id,
    fromCustomer: item.direction === 'INBOUND',
    text: messageText(item.content),
    pending: item.deliveryStatus === 'PENDING',
    at: item.at,
  };
}

export const conversationDetailSchema = z
  .object({ conversation: conversationSummarySchema, timeline: z.array(timelineItemSchema) })
  .transform((detail) => ({ conversation: detail.conversation, timeline: detail.timeline.map(toTimelineItem) }));
