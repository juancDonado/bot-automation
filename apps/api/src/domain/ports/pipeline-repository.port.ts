import type { TagColor } from '../conversation/conversation-tag';
import type { Loss, LossReason, PipelineStage } from '../pipeline/pipeline-stage';

/** Who moved a conversation in the pipeline; null = the bot (it registered a lead). */
export type PipelineActor = { readonly userId: string; readonly name: string } | null;

export interface PipelineStageData {
  readonly name: string;
  readonly color: TagColor;
}

/** Where a conversation stands in the pipeline. */
export interface ConversationPipelineState {
  readonly stageId: string | null;
  readonly dealValue: string | null;
  readonly stageChangedAt: Date | null;
  /** Why it was lost; set only while it sits in the LOST stage. */
  readonly lossReason: LossReason | null;
  readonly lossNote: string | null;
}

/** A company's pipeline stages and where each conversation stands in them. */
export interface PipelineRepositoryPort {
  /** The company's stages, creating the default ones the first time (idempotent). */
  stages(tenantId: string): Promise<readonly PipelineStage[]>;
  /** A new OPEN stage after the others; throws PipelineStageNameTakenError on a repeated name. */
  createStage(tenantId: string, data: PipelineStageData, position: number): Promise<PipelineStage>;
  /** Null when the company has no such stage; throws PipelineStageNameTakenError on a repeated name. */
  updateStage(tenantId: string, stageId: string, data: PipelineStageData): Promise<PipelineStage | null>;
  /** Positions of the open stages, in the given order (the caller checked they are all of them). */
  reorderStages(tenantId: string, openStageIds: readonly string[]): Promise<void>;
  conversationsInStage(tenantId: string, stageId: string): Promise<number>;
  /**
   * Deletes the stage; its conversations move to `moveTo` first (each with a chat mark by the actor).
   * The caller checked both stages belong to the company.
   */
  removeStage(tenantId: string, stageId: string, moveTo: PipelineStage | null, actor: PipelineActor): Promise<void>;

  /** Null when the company has no such conversation. */
  conversationState(tenantId: string, conversationId: string): Promise<ConversationPipelineState | null>;
  /**
   * Puts it in the stage (null = takes it out) with a chat mark; the caller checked the stage is the
   * company's and that `loss` goes with it (only the LOST stage has one).
   */
  moveConversation(
    tenantId: string,
    conversationId: string,
    stage: PipelineStage | null,
    actor: PipelineActor,
    loss: Loss | null,
  ): Promise<ConversationPipelineState>;
  /** Corrects why a conversation already in the LOST stage was lost (no new chat mark). */
  setLoss(tenantId: string, conversationId: string, loss: Loss): Promise<void>;
  setDealValue(tenantId: string, conversationId: string, dealValue: string | null): Promise<void>;
  /** Puts it in `stage` only if it is not in the pipeline yet; true when it entered. */
  enterIfOutside(tenantId: string, conversationId: string, stage: PipelineStage): Promise<boolean>;
}
