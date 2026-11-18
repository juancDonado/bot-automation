import type { ConversationStatus } from '../conversation/conversation-status.enum';
import type { MessageChannelContact } from './portal-contact.type';
import type { ChannelType } from '../messaging/message-channel.enum';
import type { MessageContent } from '../messaging/message-content.type';
import type { MessageDeliveryStatus } from '../messaging/message-delivery-status.enum';
import type { MessageDirection } from '../messaging/message-direction.enum';

export const DEFAULT_CONVERSATION_PAGE_SIZE = 20;
export const MAX_CONVERSATION_PAGE_SIZE = 50;

export interface ConversationListFilter {
  /** Matches the contact's display name or phone/id (case-insensitive, partial). */
  readonly search?: string;
  readonly status?: ConversationStatus;
  readonly channel?: ChannelType;
  /** Only conversations with at least one lead. */
  readonly onlyLeads?: boolean;
  /** Opaque cursor from a previous page's nextCursor. */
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
}

/** Messages, tool runs and hand-offs of one conversation, merged by time. */
export type ConversationTimelineItem =
  | {
      readonly kind: 'message';
      readonly id: string;
      readonly direction: MessageDirection;
      readonly content: MessageContent;
      readonly deliveryStatus: MessageDeliveryStatus;
      readonly at: Date;
    }
  | {
      readonly kind: 'tool';
      readonly toolName: string;
      readonly succeeded: boolean;
      readonly countedAsLead: boolean;
      readonly at: Date;
    }
  | { readonly kind: 'handoff'; readonly at: Date };

export interface ConversationPage {
  readonly items: readonly ConversationSummary[];
  readonly nextCursor: string | null;
}

export interface ConversationDetail {
  readonly summary: ConversationSummary;
  readonly timeline: readonly ConversationTimelineItem[];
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
    case 'UNSUPPORTED':
      return `[${content.rawType}]`;
  }
}
