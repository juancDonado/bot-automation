import type { AssignmentEventType } from '../conversation/assignment-event-type.enum';
import type { AppliedTag } from '../conversation/conversation-tag';
import type { ConversationSummaryRecord } from '../conversation/conversation-summary';
import type { ConversationStatus } from '../conversation/conversation-status.enum';
import type { MessageChannelContact } from './portal-contact.type';
import type { ChannelType } from '../messaging/message-channel.enum';
import type { MessageContent } from '../messaging/message-content.type';
import type { MessageDeliveryStatus } from '../messaging/message-delivery-status.enum';
import type { MessageDirection } from '../messaging/message-direction.enum';
import type { LossReason, PipelineStageKind, StagePreset } from '../pipeline/pipeline-stage';

export const DEFAULT_CONVERSATION_PAGE_SIZE = 20;
export const MAX_CONVERSATION_PAGE_SIZE = 50;
/** Meta lets a business write free text only this long after the customer's last message. */
export const REPLY_WINDOW_MS = 24 * 60 * 60 * 1000;

/** Human inbox views: everything, waiting for a person with nobody on it, or assigned to the viewer. */
export type ConversationView = 'all' | 'unassigned' | 'mine';

/** By last activity: newest first (default) or oldest first (who has waited longest). */
export type ConversationSort = 'newest' | 'oldest';

export interface ConversationCounts {
  readonly all: number;
  readonly unassigned: number;
  readonly mine: number;
  readonly leads: number;
}

export interface ConversationListFilter {
  /** Matches the contact's display name or phone/id (case-insensitive, partial). */
  readonly search?: string;
  readonly status?: ConversationStatus;
  readonly channel?: ChannelType;
  /** Only conversations with at least one lead. */
  readonly onlyLeads?: boolean;
  /** Only conversations carrying this tag of the company. */
  readonly tagId?: string;
  readonly view?: ConversationView;
  /** Who is looking (needed by the "mine" view). */
  readonly viewerUserId?: string;
  readonly sort?: ConversationSort;
  /** Opaque cursor from a previous page's nextCursor (of the same sort). */
  readonly cursor?: string;
  readonly limit: number;
}

/** One row of the portal's conversation list. */
export interface ConversationSummary {
  readonly id: string;
  readonly channel: ChannelType;
  readonly contact: MessageChannelContact;
  readonly status: ConversationStatus;
  readonly lastMessageAt: Date;
  readonly lastMessagePreview: string | null;
  readonly hasLead: boolean;
  readonly hasHandoff: boolean;
  /** Person attending it from the portal; null when nobody (or the user was deleted). */
  readonly assignee: { readonly id: string; readonly name: string } | null;
  /** The company's tags it carries, by name, and whether the bot put each one. */
  readonly tags: readonly AppliedTag[];
  /** Where it stands in the sales pipeline; null when it is not in it. */
  readonly pipeline: {
    readonly stageId: string;
    /** Decimal string ("1200.00"); null = not set. */
    readonly dealValue: string | null;
    readonly stageChangedAt: Date | null;
    /** Why it was lost (only in the LOST stage). */
    readonly lossReason: LossReason | null;
    readonly lossNote: string | null;
  } | null;
}

/** Messages, tool runs and hand-offs of one conversation, merged by time. */
export type ConversationTimelineItem =
  | {
      readonly kind: 'message';
      readonly id: string;
      readonly direction: MessageDirection;
      readonly content: MessageContent;
      readonly deliveryStatus: MessageDeliveryStatus;
      /** Person who wrote an outbound message from the portal; null = bot (or customer). */
      readonly sentBy: { readonly name: string } | null;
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
      readonly kind: 'stage';
      /** Stage it moved to (as it was named then); null = taken out of the pipeline. */
      readonly toStage: {
        readonly name: string | null;
        readonly preset: StagePreset | null;
        readonly kind: PipelineStageKind;
      } | null;
      /** Set when it moved to the LOST stage. */
      readonly lossReason: LossReason | null;
      /** Null = the bot (it entered the pipeline with a lead). */
      readonly actorName: string | null;
      readonly at: Date;
    }
  | {
      readonly kind: 'assignment';
      readonly type: AssignmentEventType;
      readonly actorName: string;
      readonly fromName: string | null;
      readonly at: Date;
    };

export interface ConversationPage {
  readonly items: readonly ConversationSummary[];
  readonly nextCursor: string | null;
}

export interface ConversationDetail {
  readonly summary: ConversationSummary;
  readonly timeline: readonly ConversationTimelineItem[];
  /** Last customer message + 24 h; null when the customer never wrote. */
  readonly replyWindowEndsAt: Date | null;
  /** Newest AI summary of the conversation, if any. */
  readonly aiSummary: ConversationSummaryRecord | null;
}

/** What the agent knows about the customer of one conversation (the inbox side panel). */
export interface ConversationContactProfile {
  readonly contact: MessageChannelContact;
  readonly channel: ChannelType;
  /** When the customer first wrote on this channel (the conversation's start). */
  readonly firstContactAt: Date;
  readonly inboundMessages: number;
  readonly leads: number;
  /** Data the newest lead-counting tool run captured, as label → value; null without leads. */
  readonly latestLead: {
    readonly toolName: string;
    readonly fields: Readonly<Record<string, string>>;
    readonly at: Date;
  } | null;
}

/** One-line preview of a message for the conversation list. */
export function messagePreview(content: MessageContent): string {
  switch (content.type) {
    case 'TEXT':
      return content.text;
    case 'IMAGE':
    case 'AUDIO':
    case 'VIDEO':
    case 'DOCUMENT':
      return content.caption ?? `[${content.type}]`;
    case 'LOCATION':
      return content.label ?? '[LOCATION]';
    case 'INTERACTIVE':
      return content.title;
    case 'TEMPLATE':
      return content.text;
    case 'UNSUPPORTED':
      return `[${content.rawType}]`;
  }
}
