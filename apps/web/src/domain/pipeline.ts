import type { ConversationSummary } from './conversation';
import type { TagColor } from './tag';

/** Still being worked, or closed as won or lost (mirror of the API). */
export type StageKind = 'OPEN' | 'WON' | 'LOST';

/** Default stages: the UI names them until the company renames them. */
export const STAGE_PRESETS = ['new', 'contacted', 'proposal', 'won', 'lost'] as const;
export type StagePreset = (typeof STAGE_PRESETS)[number];

export const STAGE_NAME_MAX = 30;

/** Why a deal was lost (mirror of the API): fixed, so the metrics can group them. */
export const LOSS_REASONS = ['PRICE', 'COMPETITOR', 'NO_RESPONSE', 'NOT_NOW', 'OTHER'] as const;
export type LossReason = (typeof LOSS_REASONS)[number];
export const LOSS_NOTE_MAX = 500;

export interface Loss {
  readonly reason: LossReason;
  /** Null when there is nothing to add. */
  readonly note: string | null;
}

export const MAX_OPEN_STAGES = 10;

/** A stage of the company's sales pipeline. The API lists them in board order. */
export interface PipelineStage {
  readonly id: string;
  /** Null while a default stage keeps its preset name. */
  readonly name: string | null;
  readonly preset: StagePreset | null;
  readonly color: TagColor;
  readonly kind: StageKind;
  readonly position: number;
}

export interface StageInput {
  readonly name: string;
  readonly color: TagColor;
}

/** Where a conversation stands in the pipeline. */
export interface ConversationPipeline {
  readonly stageId: string;
  /** Decimal string ("1200.00"); null = not set. */
  readonly dealValue: string | null;
  readonly stageChangedAt: Date | null;
  /** Why it was lost; only in the LOST stage. */
  readonly lossReason: LossReason | null;
  readonly lossNote: string | null;
}

export interface PipelineChange {
  /** Null takes it out of the pipeline. */
  readonly stageId?: string | null;
  /** Null clears it. */
  readonly dealValue?: string | null;
  /** Required to move it to the LOST stage; alone, it corrects the reason of one already lost. */
  readonly lossReason?: LossReason;
  readonly lossNote?: string | null;
}

export interface BoardColumn {
  readonly stage: PipelineStage;
  readonly count: number;
  /** Sum of the deal values of the whole column, as a decimal string. */
  readonly totalValue: string;
  /** The newest in the stage (up to 100). */
  readonly conversations: readonly ConversationSummary[];
}

export interface PipelineBoard {
  readonly columns: readonly BoardColumn[];
  /** Won and lost show what closed since this date. */
  readonly closedSince: Date;
}

export interface BoardFilter {
  readonly assigneeId?: string;
  readonly tagId?: string;
}

/** Up to 12 digits and 2 decimals, not negative (same rule as the API). */
const DEAL_VALUE = /^\d{1,12}([.,]\d{1,2})?$/;

/**
 * What the user typed as a value, ready for the API: "1.200.000" or "1200000,5" → "1200000.5";
 * empty → null; undefined when it is not an amount.
 */
export function parseDealValue(text: string): string | null | undefined {
  const trimmed = text.trim();
  if (!trimmed) return null;
  // Colombian thousands use dots: drop them when every group after the first has three digits.
  const withoutThousands = /^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(trimmed) ? trimmed.replace(/\./g, '') : trimmed;
  if (!DEAL_VALUE.test(withoutThousands)) return undefined;
  return withoutThousands.replace(',', '.');
}
