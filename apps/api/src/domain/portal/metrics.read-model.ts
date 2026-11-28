import type { ChannelType } from '../messaging/message-channel.enum';
import type { LossReason, PipelineStage } from '../pipeline/pipeline-stage';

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

/**
 * How the period's conversations ended, each counted once: hand-off wins over lead, lead over
 * the rest. Without either, the bot resolved it only if it answered and no agent wrote; the
 * remaining ones (an agent took them, or the bot never answered) are `other`.
 */
export interface MetricsOutcomes {
  readonly handedOff: number;
  readonly lead: number;
  readonly resolvedByBot: number;
  readonly other: number;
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
  readonly pipeline: PipelineMetrics;
}

/** How many conversations, and their summed deal value (decimal string), one stage holds. */
export interface PipelineStageCount {
  readonly stageId: string;
  readonly count: number;
  readonly value: string;
}

/** Raw pipeline numbers of one period, per stage (the use case gives them meaning). */
export interface PipelineMetricsData {
  /** Every conversation in the pipeline right now. */
  readonly current: readonly PipelineStageCount[];
  /** Those that entered their current stage within the period. */
  readonly enteredInPeriod: readonly PipelineStageCount[];
  /** Lost within the period, per reason (null = moved there without one). */
  readonly lossReasons: readonly { readonly reason: LossReason | null; readonly count: number }[];
}

export interface DealTotals {
  readonly count: number;
  /** Decimal string ("0.00" when none). */
  readonly value: string;
}

/**
 * The Dashboard's sales numbers. Won and lost count the deals that closed within the period and
 * are still closed; open is the pipeline right now, whatever the period.
 */
export interface PipelineMetrics {
  readonly won: DealTotals;
  readonly lost: DealTotals;
  readonly previousWon: DealTotals;
  readonly previousLost: DealTotals;
  /** Won over won + lost, as a rounded %; null without closed deals. */
  readonly conversionRate: number | null;
  readonly previousConversionRate: number | null;
  readonly open: DealTotals;
  /** Open stages in board order, with what each holds now. */
  readonly openStages: readonly (DealTotals & { readonly stage: PipelineStage })[];
  /** Most frequent first. */
  readonly lossReasons: readonly { readonly reason: LossReason | null; readonly count: number }[];
}
