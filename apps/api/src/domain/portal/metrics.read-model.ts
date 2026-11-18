import type { ChannelType } from '../messaging/message-channel.enum';

/** [from, to) in UTC instants; `tz` is the IANA zone the days are grouped in. */
export interface MetricsPeriod {
  readonly from: Date;
  readonly to: Date;
  readonly tz: string;
}

export interface MetricsTotals {
  /** Conversations with at least one inbound message in the period. */
  readonly conversations: number;
  /** INBOUND messages in the period. */
  readonly inboundMessages: number;
  /** Successful tool runs flagged countedAsLead in the period. */
  readonly leads: number;
  /** ConversationHandoff rows in the period. */
  readonly handoffs: number;
}

export interface DailyMessages {
  /** YYYY-MM-DD in the period's tz. */
  readonly day: string;
  readonly inbound: number;
  /** OUTBOUND, SENT bot replies (they answer an inbound message). */
  readonly botReplies: number;
}

/** How the period's conversations ended: hand-off wins over lead, lead over "resolved by the bot". */
export interface MetricsOutcomes {
  readonly handedOff: number;
  readonly lead: number;
  readonly resolvedByBot: number;
}

export interface ChannelMetrics {
  readonly channel: ChannelType;
  readonly conversations: number;
  readonly leads: number;
  /** Median seconds between an inbound message and the bot reply to it; null without replies. */
  readonly medianResponseSeconds: number | null;
}

export interface PortalMetrics {
  readonly period: MetricsPeriod;
  readonly totals: MetricsTotals;
  /** Same-length period immediately before `period`, for the % change. */
  readonly previousTotals: MetricsTotals;
  readonly messagesPerDay: readonly DailyMessages[];
  readonly outcomes: MetricsOutcomes;
  readonly perChannel: readonly ChannelMetrics[];
}
