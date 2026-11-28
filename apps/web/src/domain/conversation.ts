import type { Channel } from './channel';
import type { ConversationPipeline, LossReason, StageKind, StagePreset } from './pipeline';
import type { ConversationTag } from './tag';

/** Same values as the backend's ConversationStatus. */
export enum ConversationStatus {
  OPEN = 'OPEN',
  WAITING_AI = 'WAITING_AI',
  WAITING_HUMAN = 'WAITING_HUMAN',
  CLOSED = 'CLOSED',
  ARCHIVED = 'ARCHIVED',
}

export interface Contact {
  /** Phone number or channel id of the customer. */
  readonly externalId: string;
  readonly displayName: string | null;
}

export function contactName(contact: Contact): string {
  return contact.displayName?.trim() || contact.externalId;
}

export interface ConversationSummary {
  readonly id: string;
  readonly channel: Channel;
  readonly contact: Contact;
  readonly status: ConversationStatus;
  readonly lastMessageAt: Date;
  readonly lastMessagePreview: string | null;
  readonly hasLead: boolean;
  readonly hasHandoff: boolean;
  /** Person attending it from the portal; null when nobody. */
  readonly assignee: { readonly id: string; readonly name: string } | null;
  /** The company's tags it carries, by name. */
  readonly tags: readonly ConversationTag[];
  /** Where it stands in the sales pipeline; null when it is not in it. */
  readonly pipeline: ConversationPipeline | null;
}

/** Human inbox views: everything, waiting for a person with nobody on it, or mine. */
export type ConversationView = 'all' | 'unassigned' | 'mine';

export interface ConversationCounts {
  readonly all: number;
  readonly unassigned: number;
  readonly mine: number;
  readonly leads: number;
}

export type AssignmentEventType = 'TAKEN' | 'TRANSFERRED' | 'RELEASED' | 'AUTO_ASSIGNED';

/** What the agent knows about the customer of a conversation (panel next to the chat). */
export interface ContactProfile {
  readonly contact: Contact;
  readonly channel: Channel;
  /** When the customer first wrote on this channel. */
  readonly firstContactAt: Date;
  readonly inboundMessages: number;
  readonly leads: number;
  /** What the newest lead-counting tool captured, as label → text; null without leads. */
  readonly latestLead: {
    readonly toolName: string;
    readonly fields: Readonly<Record<string, string>>;
    readonly at: Date;
  } | null;
}

/** AI summary of a conversation: made on hand-off, or asked for from the inbox. */
export interface ConversationSummaryView {
  readonly text: string;
  readonly trigger: 'HANDOFF' | 'MANUAL';
  readonly requestedByName: string | null;
  readonly at: Date;
}

export interface ConversationFilter {
  readonly search?: string;
  readonly status?: ConversationStatus;
  readonly channel?: Channel;
  readonly onlyLeads?: boolean;
  /** Only conversations carrying this tag. */
  readonly tagId?: string;
  readonly view?: ConversationView;
  /** By last activity; newest first unless 'oldest'. */
  readonly sort?: ConversationSort;
}

export type ConversationSort = 'newest' | 'oldest';

/** One entry of a conversation: a message, something the bot ran, or a hand-off to a person. */
export type TimelineItem =
  | {
      readonly kind: 'message';
      readonly id: string;
      /** True when the customer wrote it; false when the business (bot or agent) did. */
      readonly fromCustomer: boolean;
      /** The written text, or the caption / file name / option title of a non-text message. */
      readonly text: string;
      /** What a non-text message carries (null for plain text); the UI names it. */
      readonly media: MessageMedia | null;
      /** Stored but not yet confirmed as sent. */
      readonly pending: boolean;
      /** Person who wrote it from the portal; null = bot (or the customer). */
      readonly author: string | null;
      readonly at: Date;
    }
  | {
      readonly kind: 'tool';
      readonly toolName: string;
      readonly succeeded: boolean;
      readonly countedAsLead: boolean;
      readonly at: Date;
    }
  | {
      readonly kind: 'handoff';
      /** Why the bot handed it off; null on hand-offs recorded before reasons were stored. */
      readonly reason: string | null;
      readonly at: Date;
    }
  | {
      readonly kind: 'assignment';
      readonly type: AssignmentEventType;
      readonly actorName: string;
      readonly fromName: string | null;
      readonly at: Date;
    }
  | {
      readonly kind: 'stage';
      /** Stage it moved to, as it was named then; null = taken out of the pipeline. */
      readonly toStage: {
        readonly name: string | null;
        readonly preset: StagePreset | null;
        readonly kind: StageKind;
      } | null;
      /** Set when it moved to the LOST stage. */
      readonly lossReason: LossReason | null;
      /** Null = the bot (it entered the pipeline with a lead). */
      readonly actorName: string | null;
      readonly at: Date;
    };

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

export type ReplyWindow =
  | { readonly open: false }
  | { readonly open: true; readonly unit: 'hours' | 'minutes'; readonly left: number; readonly urgent: boolean };

/**
 * Meta's free-text window (24 h after the customer's last message), as the
 * reply box shows it: hours left, minutes when under an hour (urgent), closed.
 */
export function replyWindow(endsAt: Date | null, now: Date): ReplyWindow {
  const left = endsAt === null ? 0 : endsAt.getTime() - now.getTime();
  if (left <= 0) return { open: false };
  if (left < HOUR_MS)
    return { open: true, unit: 'minutes', left: Math.max(1, Math.floor(left / MINUTE_MS)), urgent: true };
  return { open: true, unit: 'hours', left: Math.floor(left / HOUR_MS), urgent: false };
}

/** A message body as the API sends it; only the fields needed to describe it. */
export interface RawMessageContent {
  readonly type: string;
  readonly text?: string;
  readonly caption?: string;
  readonly label?: string;
  readonly title?: string;
}

/**
 * What a non-text message carries; OPTION = a button or list choice, TEMPLATE = a WhatsApp template
 * the business sent, UNSUPPORTED = anything else.
 */
export const MESSAGE_MEDIA = [
  'IMAGE',
  'AUDIO',
  'VIDEO',
  'DOCUMENT',
  'LOCATION',
  'OPTION',
  'TEMPLATE',
  'UNSUPPORTED',
] as const;
export type MessageMedia = (typeof MESSAGE_MEDIA)[number];

const FILE_MEDIA = new Set<string>(['IMAGE', 'AUDIO', 'VIDEO', 'DOCUMENT', 'LOCATION']);

/** A message as the inbox shows it: its text, or what it carries plus its caption, file name or title. */
export function describeMessage(content: RawMessageContent): { text: string; media: MessageMedia | null } {
  if (content.type === 'TEXT') return { text: content.text ?? '', media: null };
  if (content.type === 'INTERACTIVE') return { text: content.title ?? '', media: 'OPTION' };
  if (content.type === 'TEMPLATE') return { text: content.text ?? '', media: 'TEMPLATE' };
  if (!FILE_MEDIA.has(content.type)) return { text: '', media: 'UNSUPPORTED' };
  return { text: content.caption ?? content.label ?? '', media: content.type as MessageMedia };
}
