import type { Channel } from './channel';

export interface MetricsTotals {
  readonly conversations: number;
  readonly inboundMessages: number;
  readonly leads: number;
  readonly handoffs: number;
}

export interface DailyMessages {
  /** `YYYY-MM-DD` in the period's time zone. */
  readonly day: string;
  readonly inbound: number;
  readonly botReplies: number;
}

/**
 * How the period's conversations ended, each counted once: hand-off, lead, resolved by the bot
 * (it answered and no agent wrote) or other (an agent took it, or the bot never answered).
 */
export interface MetricsOutcomes {
  readonly handedOff: number;
  readonly lead: number;
  readonly resolvedByBot: number;
  readonly other: number;
}

export interface ChannelMetrics {
  readonly channel: Channel;
  readonly conversations: number;
  readonly leads: number;
  /** Median seconds the bot took to reply; null without replies. */
  readonly medianResponseSeconds: number | null;
}

export interface PortalMetrics {
  readonly totals: MetricsTotals;
  /** Same-length period right before, for the variation. */
  readonly previousTotals: MetricsTotals;
  readonly messagesPerDay: readonly DailyMessages[];
  readonly outcomes: MetricsOutcomes;
  readonly perChannel: readonly ChannelMetrics[];
}

/** Rounded % variation against the previous period; null when there was nothing before. */
export function percentChange(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}
