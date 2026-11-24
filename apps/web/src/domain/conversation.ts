import type { Channel } from './channel';

/** Same values as the backend's ConversationStatus. */
export enum ConversationStatus {
  OPEN = 'OPEN',
  WAITING_AI = 'WAITING_AI',
  WAITING_HUMAN = 'WAITING_HUMAN',
  CLOSED = 'CLOSED',
  ARCHIVED = 'ARCHIVED',
}

export const CONVERSATION_STATUS_LABEL: Readonly<Record<ConversationStatus, string>> = {
  [ConversationStatus.OPEN]: 'Abierta',
  [ConversationStatus.WAITING_AI]: 'Esperando al bot',
  [ConversationStatus.WAITING_HUMAN]: 'Esperando humano',
  [ConversationStatus.CLOSED]: 'Cerrada',
  [ConversationStatus.ARCHIVED]: 'Archivada',
};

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
}

/** Human inbox views: everything, waiting for a person with nobody on it, or mine. */
export type ConversationView = 'all' | 'unassigned' | 'mine';

export interface ConversationCounts {
  readonly all: number;
  readonly unassigned: number;
  readonly mine: number;
  readonly leads: number;
}

export type AssignmentEventType = 'TAKEN' | 'TRANSFERRED' | 'RELEASED';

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
      readonly text: string;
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
    };

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

/**
 * Meta's free-text window (24 h after the customer's last message), as the
 * reply box shows it: hours left, minutes when under an hour (urgent), closed.
 */
export function replyWindowLabel(endsAt: Date | null, now: Date): { open: boolean; text: string; urgent: boolean } {
  const left = endsAt === null ? 0 : endsAt.getTime() - now.getTime();
  if (left <= 0) return { open: false, text: 'Ventana cerrada', urgent: false };
  if (left < HOUR_MS)
    return { open: true, text: `quedan ${Math.max(1, Math.floor(left / MINUTE_MS))} min`, urgent: true };
  return { open: true, text: `quedan ${Math.floor(left / HOUR_MS)} h`, urgent: false };
}

/** A message body as the API sends it; only the fields needed to describe it. */
export interface RawMessageContent {
  readonly type: string;
  readonly text?: string;
  readonly caption?: string;
  readonly label?: string;
  readonly title?: string;
}

const MEDIA_LABEL: Readonly<Record<string, string>> = {
  IMAGE: 'Imagen',
  AUDIO: 'Audio',
  VIDEO: 'Video',
  DOCUMENT: 'Documento',
  LOCATION: 'Ubicación',
};

/** What to show for a message: its text, or a description of what it carries. */
export function messageText(content: RawMessageContent): string {
  if (content.type === 'TEXT') return content.text ?? '';
  if (content.type === 'INTERACTIVE') return content.title ?? 'Opción elegida';
  const label = MEDIA_LABEL[content.type];
  if (!label) return 'Mensaje no soportado';
  const detail = content.caption ?? content.label;
  return detail ? `${label}: ${detail}` : label;
}

/** Text of the mark a tool run leaves on the timeline. */
export function toolMark(tool: { toolName: string; succeeded: boolean; countedAsLead: boolean }): string {
  if (tool.countedAsLead) return 'Lead registrado';
  return tool.succeeded ? `Tool ${tool.toolName}` : `Tool ${tool.toolName} (falló)`;
}
