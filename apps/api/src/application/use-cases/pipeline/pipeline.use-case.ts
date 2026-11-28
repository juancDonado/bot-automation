import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import {
  type BoardColumnQuery,
  CLOSED_STAGE_WINDOW_DAYS,
  cleanDealValue,
  cleanLoss,
  cleanStageInput,
  type Clock,
  type ConversationPipelineState,
  DomainError,
  type LossReason,
  MAX_OPEN_STAGES,
  type PipelineActor,
  type PipelineBoard,
  type PipelineBoardFilter,
  type PipelineRepositoryPort,
  type PipelineStage,
  type PipelineStageInput,
  type PortalConversationQueryPort,
  sortStages,
  systemClock,
} from '../../../domain';
import { ConversationNotFoundError } from '../../errors/application.error';
import {
  PipelineStageLockedError,
  PipelineStageNotEmptyError,
  PipelineStageNotFoundError,
} from '../../errors/portal.errors';
import { CLOCK, PIPELINE_REPOSITORY_PORT, PORTAL_CONVERSATION_QUERY_PORT } from '../../ports/injection-tokens';

const DAY_MS = 24 * 60 * 60 * 1000;

async function findStage(pipeline: PipelineRepositoryPort, tenantId: string, stageId: string): Promise<PipelineStage> {
  const stage = (await pipeline.stages(tenantId)).find((candidate) => candidate.id === stageId);
  if (!stage) throw new PipelineStageNotFoundError(stageId);
  return stage;
}

/** A company's stages: everyone who reads conversations sees them; the owner shapes them. */
@Injectable()
export class ManagePipelineStagesUseCase {
  constructor(@Inject(PIPELINE_REPOSITORY_PORT) private readonly pipeline: PipelineRepositoryPort) {}

  /** In board order: the open stages, then won, then lost. */
  async list(tenantId: string): Promise<PipelineStage[]> {
    return sortStages(await this.pipeline.stages(tenantId));
  }

  /** A new open stage, placed after the other open ones. */
  async create(tenantId: string, input: PipelineStageInput): Promise<PipelineStage> {
    const data = cleanStageInput(input);
    const open = (await this.pipeline.stages(tenantId)).filter((stage) => stage.kind === 'OPEN');
    if (open.length >= MAX_OPEN_STAGES) {
      throw new DomainError('PIPELINE_STAGE_LIMIT', `A pipeline can have at most ${MAX_OPEN_STAGES} open stages.`, {
        max: MAX_OPEN_STAGES,
      });
    }
    const position = Math.max(-1, ...open.map((stage) => stage.position)) + 1;
    return this.pipeline.createStage(tenantId, data, position);
  }

  /** Renames or recolors any stage, won and lost included. */
  async update(tenantId: string, stageId: string, input: PipelineStageInput): Promise<PipelineStage> {
    const updated = await this.pipeline.updateStage(tenantId, stageId, cleanStageInput(input));
    if (!updated) throw new PipelineStageNotFoundError(stageId);
    return updated;
  }

  /** New order of the open stages: every one of them, each once. */
  async reorder(tenantId: string, openStageIds: readonly string[]): Promise<PipelineStage[]> {
    const open = (await this.pipeline.stages(tenantId)).filter((stage) => stage.kind === 'OPEN');
    const sameSet =
      new Set(openStageIds).size === openStageIds.length &&
      openStageIds.length === open.length &&
      open.every((stage) => openStageIds.includes(stage.id));
    if (!sameSet) {
      throw new DomainError('INVALID_INPUT', 'The new order must list every open stage once.');
    }
    await this.pipeline.reorderStages(tenantId, openStageIds);
    return this.list(tenantId);
  }

  /**
   * Deletes an open stage (never won, lost or the last open one). If it holds conversations,
   * `moveToStageId` says where they go.
   */
  async remove(tenantId: string, stageId: string, moveToStageId: string | null, actor: PipelineActor): Promise<void> {
    const stages = await this.pipeline.stages(tenantId);
    const stage = stages.find((candidate) => candidate.id === stageId);
    if (!stage) throw new PipelineStageNotFoundError(stageId);
    const openCount = stages.filter((candidate) => candidate.kind === 'OPEN').length;
    if (stage.kind !== 'OPEN' || openCount <= 1) throw new PipelineStageLockedError(stageId);

    const moveTo = moveToStageId === null ? null : (stages.find((candidate) => candidate.id === moveToStageId) ?? null);
    if (moveToStageId !== null && (!moveTo || moveTo.id === stageId)) {
      throw new PipelineStageNotFoundError(moveToStageId);
    }
    const held = await this.pipeline.conversationsInStage(tenantId, stageId);
    if (held > 0 && !moveTo) throw new PipelineStageNotEmptyError(stageId, held);

    await this.pipeline.removeStage(tenantId, stageId, held > 0 ? moveTo : null, actor);
  }
}

export interface ConversationPipelineChange {
  /** Absent = keep the stage; null = take it out of the pipeline. */
  readonly stageId?: string | null;
  /** Absent = keep the value; null = clear it. */
  readonly dealValue?: string | null;
  /** Required to move it to the LOST stage; alone, it corrects the reason of one already lost. */
  readonly lossReason?: LossReason | null;
  readonly lossNote?: string | null;
}

/** Any member who answers customers moves a conversation through the pipeline and sets its value. */
@Injectable()
export class UpdateConversationPipelineUseCase {
  constructor(@Inject(PIPELINE_REPOSITORY_PORT) private readonly pipeline: PipelineRepositoryPort) {}

  async execute(
    tenantId: string,
    conversationId: string,
    change: ConversationPipelineChange,
    actor: NonNullable<PipelineActor>,
  ): Promise<ConversationPipelineState> {
    const dealValue = change.dealValue === undefined ? undefined : cleanDealValue(change.dealValue);
    let state = await this.pipeline.conversationState(tenantId, conversationId);
    if (!state) throw new ConversationNotFoundError(tenantId, conversationId);

    const touchesLoss = change.lossReason !== undefined || change.lossNote !== undefined;
    if (change.stageId !== undefined && change.stageId !== state.stageId) {
      const stage = change.stageId === null ? null : await findStage(this.pipeline, tenantId, change.stageId);
      const loss = cleanLoss(stage?.kind ?? null, change.lossReason, change.lossNote);
      state = await this.pipeline.moveConversation(tenantId, conversationId, stage, actor, loss);
    } else if (touchesLoss) {
      // Already where it is: only a conversation in the LOST stage takes a (corrected) reason.
      const stage = state.stageId === null ? null : await findStage(this.pipeline, tenantId, state.stageId);
      const loss = cleanLoss(
        stage?.kind ?? null,
        change.lossReason === undefined ? state.lossReason : change.lossReason,
        change.lossNote === undefined ? state.lossNote : change.lossNote,
      );
      if (loss) {
        await this.pipeline.setLoss(tenantId, conversationId, loss);
        state = { ...state, lossReason: loss.reason, lossNote: loss.note };
      }
    }
    if (dealValue !== undefined && dealValue !== state.dealValue) {
      await this.pipeline.setDealValue(tenantId, conversationId, dealValue);
      state = { ...state, dealValue };
    }
    return state;
  }
}

/** The board: one column per stage, won and lost limited to what closed lately. */
@Injectable()
export class GetPipelineBoardUseCase {
  constructor(
    @Inject(PIPELINE_REPOSITORY_PORT) private readonly pipeline: PipelineRepositoryPort,
    @Inject(PORTAL_CONVERSATION_QUERY_PORT) private readonly conversations: PortalConversationQueryPort,
    @Optional() @Inject(CLOCK) private readonly clock: Clock = systemClock,
  ) {}

  async execute(tenantId: string, filter: PipelineBoardFilter): Promise<PipelineBoard> {
    const stages = sortStages(await this.pipeline.stages(tenantId));
    const closedSince = new Date(this.clock().getTime() - CLOSED_STAGE_WINDOW_DAYS * DAY_MS);
    const queries: BoardColumnQuery[] = stages.map((stage) => ({
      stageId: stage.id,
      closedSince: stage.kind === 'OPEN' ? null : closedSince,
    }));
    const data = await this.conversations.pipelineBoard(tenantId, queries, filter);
    return {
      closedSince,
      columns: stages.map((stage, index) => ({
        stage,
        ...(data[index] ?? { stageId: stage.id, count: 0, totalValue: '0.00', conversations: [] }),
      })),
    };
  }
}

/**
 * When the bot registers a lead, the conversation enters the first open stage, unless it is already
 * in the pipeline. Best effort: it runs inside the message loop, so it logs and never throws.
 */
@Injectable()
export class EnterPipelineOnLeadUseCase {
  private readonly logger = new Logger(EnterPipelineOnLeadUseCase.name);

  constructor(@Inject(PIPELINE_REPOSITORY_PORT) private readonly pipeline: PipelineRepositoryPort) {}

  async execute(tenantId: string, conversationId: string): Promise<void> {
    try {
      const [first] = sortStages(await this.pipeline.stages(tenantId));
      if (!first || first.kind !== 'OPEN') return;
      await this.pipeline.enterIfOutside(tenantId, conversationId, first);
    } catch (error) {
      this.logger.warn(
        `Conversation ${conversationId} could not enter the pipeline: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}
