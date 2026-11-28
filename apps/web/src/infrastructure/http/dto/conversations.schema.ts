import { z } from 'zod';
import { ConversationStatus, describeMessage, type TimelineItem } from '@/domain/conversation';
import { channelSchema, isoDate } from './common.schema';
import { conversationPipelineSchema, lossReasonSchema } from './pipeline.schema';
import { STAGE_PRESETS } from '@/domain/pipeline';
import { appliedTagSchema } from './tag.schema';

export const conversationSummarySchema = z.object({
  id: z.string(),
  channel: channelSchema,
  contact: z.object({ externalId: z.string(), displayName: z.string().nullable() }),
  status: z.nativeEnum(ConversationStatus),
  lastMessageAt: isoDate,
  lastMessagePreview: z.string().nullable(),
  hasLead: z.boolean(),
  hasHandoff: z.boolean(),
  assignee: z.object({ id: z.string(), name: z.string() }).nullable(),
  // Older API: no tags.
  tags: z.array(appliedTagSchema).default([]),
  pipeline: conversationPipelineSchema,
});

export const conversationCountsSchema = z.object({
  all: z.number(),
  unassigned: z.number(),
  mine: z.number(),
  leads: z.number(),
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
    sentBy: z.object({ name: z.string() }).nullable(),
    at: isoDate,
  }),
  z.object({
    kind: z.literal('tool'),
    toolName: z.string(),
    succeeded: z.boolean(),
    countedAsLead: z.boolean(),
    at: isoDate,
  }),
  z.object({ kind: z.literal('handoff'), reason: z.string().nullable(), at: isoDate }),
  z.object({
    kind: z.literal('assignment'),
    type: z.enum(['TAKEN', 'TRANSFERRED', 'RELEASED', 'AUTO_ASSIGNED']),
    actorName: z.string(),
    fromName: z.string().nullable(),
    at: isoDate,
  }),
  z.object({
    kind: z.literal('stage'),
    toStage: z
      .object({
        name: z.string().nullable(),
        preset: z.enum(STAGE_PRESETS).nullable().catch(null),
        kind: z.enum(['OPEN', 'WON', 'LOST']),
      })
      .nullable(),
    lossReason: lossReasonSchema,
    actorName: z.string().nullable(),
    at: isoDate,
  }),
]);

/** A timeline the API grew with a kind this build does not know yet keeps the rest (never breaks the chat). */
const timelineSchema = z.array(z.unknown()).transform((items) =>
  items.flatMap((item) => {
    const parsed = timelineItemSchema.safeParse(item);
    return parsed.success ? [parsed.data] : [];
  }),
);

function toTimelineItem(item: z.infer<typeof timelineItemSchema>): TimelineItem {
  if (item.kind !== 'message') return item;
  return {
    kind: 'message',
    id: item.id,
    fromCustomer: item.direction === 'INBOUND',
    ...describeMessage(item.content),
    pending: item.deliveryStatus === 'PENDING',
    author: item.sentBy?.name ?? null,
    at: item.at,
  };
}

export const summaryViewSchema = z.object({
  text: z.string(),
  trigger: z.enum(['HANDOFF', 'MANUAL']),
  requestedByName: z.string().nullable(),
  at: isoDate,
});

export const summaryResponseSchema = z.object({ summary: summaryViewSchema }).transform(({ summary }) => summary);

export const conversationDetailSchema = z
  .object({
    conversation: conversationSummarySchema.extend({ replyWindowEndsAt: isoDate.nullable() }),
    timeline: timelineSchema,
    summary: summaryViewSchema.nullish(),
  })
  .transform(({ conversation: { replyWindowEndsAt, ...conversation }, timeline, summary }) => ({
    conversation,
    timeline: timeline.map(toTimelineItem),
    replyWindowEndsAt,
    summary: summary ?? null,
  }));

export const sentMessageSchema = z
  .object({ message: timelineItemSchema })
  .transform(({ message }) => toTimelineItem(message));

export const contactProfileResponseSchema = z
  .object({
    contact: z.object({
      contact: z.object({ externalId: z.string(), displayName: z.string().nullable() }),
      channel: channelSchema,
      firstContactAt: isoDate,
      inboundMessages: z.number(),
      leads: z.number(),
      latestLead: z.object({ toolName: z.string(), fields: z.record(z.string()), at: isoDate }).nullable(),
    }),
  })
  .transform(({ contact }) => contact);
