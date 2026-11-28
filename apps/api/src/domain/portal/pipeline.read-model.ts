import type { PipelineStage } from '../pipeline/pipeline-stage';
import type { ConversationSummary } from './conversation.read-model';

/** Most conversations a board column brings (the count and total still cover them all). */
export const MAX_BOARD_CARDS_PER_STAGE = 100;
/** Won and lost columns show what closed in the last N days. */
export const CLOSED_STAGE_WINDOW_DAYS = 30;

export interface PipelineBoardFilter {
  readonly assigneeId?: string;
  readonly tagId?: string;
}

/** Where to read each column: all its open conversations, or the ones closed since a date. */
export interface BoardColumnQuery {
  readonly stageId: string;
  readonly closedSince: Date | null;
}

export interface PipelineBoardColumnData {
  readonly stageId: string;
  readonly count: number;
  /** Sum of the deal values, as a decimal string ("0.00" when none). */
  readonly totalValue: string;
  /** Newest in the stage first. */
  readonly conversations: readonly ConversationSummary[];
}

export interface PipelineBoardColumn extends PipelineBoardColumnData {
  readonly stage: PipelineStage;
}

export interface PipelineBoard {
  readonly columns: readonly PipelineBoardColumn[];
  /** Start of the won/lost window. */
  readonly closedSince: Date;
}
