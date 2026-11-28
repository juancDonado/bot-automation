import type {
  BoardFilter,
  ConversationPipeline,
  PipelineBoard,
  PipelineChange,
  PipelineStage,
  StageInput,
} from '@/domain/pipeline';

/** The company's sales pipeline: stages (the owner shapes them) and where each conversation stands. */
export interface PipelinePort {
  stages(tenantId: string): Promise<readonly PipelineStage[]>;
  createStage(tenantId: string, input: StageInput): Promise<PipelineStage>;
  updateStage(tenantId: string, stageId: string, input: StageInput): Promise<PipelineStage>;
  /** Every open stage, in the new order. */
  reorderStages(tenantId: string, openStageIds: readonly string[]): Promise<readonly PipelineStage[]>;
  /** `moveTo` is required when the stage holds conversations. */
  removeStage(tenantId: string, stageId: string, moveTo: string | null): Promise<void>;
  board(tenantId: string, filter: BoardFilter): Promise<PipelineBoard>;
  /** Null when the change took it out of the pipeline. */
  update(tenantId: string, conversationId: string, change: PipelineChange): Promise<ConversationPipeline | null>;
}
