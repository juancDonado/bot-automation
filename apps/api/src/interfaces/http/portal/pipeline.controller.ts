import { Body, Delete, Get, HttpCode, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { z } from 'zod';
import {
  GetPipelineBoardUseCase,
  ManagePipelineStagesUseCase,
  UpdateConversationPipelineUseCase,
} from '../../../application';
import {
  type ConversationPipelineState,
  type ConversationSummary,
  LOSS_NOTE_MAX,
  LOSS_REASONS,
  MAX_OPEN_STAGES,
  type PipelineBoard,
  type PipelineStage,
  STAGE_NAME_MAX,
  TAG_COLORS,
  type User,
} from '../../../domain';
import { CurrentUser } from './current-user.decorator';
import { parseInput } from './parse-input.util';
import { PortalAccess, PortalController } from './portal-access.decorator';

const ID = z.string().min(1).max(100);
const stageSchema = z.object({ name: z.string().max(STAGE_NAME_MAX * 2), color: z.enum(TAG_COLORS) }).strict();
const orderSchema = z.object({ stageIds: z.array(ID).min(1).max(MAX_OPEN_STAGES) }).strict();
const removeQuerySchema = z.object({ moveTo: ID.optional() });
const boardQuerySchema = z.object({ assigneeId: ID.optional(), tagId: ID.optional() });
const pipelineChangeSchema = z
  .object({
    stageId: ID.nullable().optional(),
    dealValue: z.string().max(20).nullable().optional(),
    lossReason: z.enum(LOSS_REASONS).nullable().optional(),
    // Longer than the limit is refused by the domain rule with its own message; this only caps the body.
    lossNote: z
      .string()
      .max(LOSS_NOTE_MAX * 2)
      .nullable()
      .optional(),
  })
  .strict()
  .refine((change) => Object.values(change).some((value) => value !== undefined), {
    message: 'Send stageId, dealValue, lossReason or lossNote.',
  });

type PipelineStateView = Omit<ConversationPipelineState, 'stageChangedAt'> & {
  readonly stageChangedAt: string | null;
};
type BoardCardView = Omit<ConversationSummary, 'lastMessageAt' | 'pipeline'> & {
  readonly lastMessageAt: string;
  readonly pipeline: PipelineStateView | null;
};
type BoardView = {
  readonly closedSince: string;
  readonly columns: readonly {
    readonly stage: PipelineStage;
    readonly count: number;
    readonly totalValue: string;
    readonly conversations: readonly BoardCardView[];
  }[];
};

function toStateView(state: ConversationPipelineState): PipelineStateView {
  return { ...state, stageChangedAt: state.stageChangedAt?.toISOString() ?? null };
}

function toCardView(summary: ConversationSummary): BoardCardView {
  return {
    ...summary,
    lastMessageAt: summary.lastMessageAt.toISOString(),
    pipeline: summary.pipeline ? toStateView(summary.pipeline) : null,
  };
}

function toBoardView(board: PipelineBoard): BoardView {
  return {
    closedSince: board.closedSince.toISOString(),
    columns: board.columns.map((column) => ({
      stage: column.stage,
      count: column.count,
      totalValue: column.totalValue,
      conversations: column.conversations.map(toCardView),
    })),
  };
}

/**
 * The company's sales pipeline: everyone who reads conversations sees the board and its stages, the
 * owner shapes the stages, and any member who answers customers moves conversations through them.
 */
@PortalController('portal/tenants/:tenantId')
export class PipelineController {
  constructor(
    private readonly stages: ManagePipelineStagesUseCase,
    private readonly board: GetPipelineBoardUseCase,
    private readonly update: UpdateConversationPipelineUseCase,
  ) {}

  @Get('pipeline/stages')
  @PortalAccess('conversations.read')
  async list(@Param('tenantId') tenantId: string): Promise<{ stages: PipelineStage[] }> {
    return { stages: await this.stages.list(tenantId) };
  }

  @Post('pipeline/stages')
  @PortalAccess('pipeline.manage')
  async create(@Param('tenantId') tenantId: string, @Body() body: unknown): Promise<{ stage: PipelineStage }> {
    return { stage: await this.stages.create(tenantId, parseInput(stageSchema, body)) };
  }

  @Put('pipeline/stages/order')
  @PortalAccess('pipeline.manage')
  async reorder(@Param('tenantId') tenantId: string, @Body() body: unknown): Promise<{ stages: PipelineStage[] }> {
    const { stageIds } = parseInput(orderSchema, body);
    return { stages: await this.stages.reorder(tenantId, stageIds) };
  }

  @Patch('pipeline/stages/:stageId')
  @PortalAccess('pipeline.manage')
  async rename(
    @Param('tenantId') tenantId: string,
    @Param('stageId') stageId: string,
    @Body() body: unknown,
  ): Promise<{ stage: PipelineStage }> {
    return { stage: await this.stages.update(tenantId, stageId, parseInput(stageSchema, body)) };
  }

  @Delete('pipeline/stages/:stageId')
  @HttpCode(204)
  @PortalAccess('pipeline.manage')
  async remove(
    @Param('tenantId') tenantId: string,
    @Param('stageId') stageId: string,
    @Query() query: unknown,
    @CurrentUser() user: User,
  ): Promise<void> {
    const { moveTo } = parseInput(removeQuerySchema, query);
    await this.stages.remove(tenantId, stageId, moveTo ?? null, { userId: user.id, name: user.name });
  }

  @Get('pipeline/board')
  @PortalAccess('conversations.read')
  async getBoard(@Param('tenantId') tenantId: string, @Query() query: unknown): Promise<BoardView> {
    return toBoardView(await this.board.execute(tenantId, parseInput(boardQuerySchema, query)));
  }

  @Patch('conversations/:conversationId/pipeline')
  @PortalAccess('conversations.reply')
  async move(
    @Param('tenantId') tenantId: string,
    @Param('conversationId') conversationId: string,
    @Body() body: unknown,
    @CurrentUser() user: User,
  ): Promise<{ pipeline: PipelineStateView }> {
    const change = parseInput(pipelineChangeSchema, body);
    const state = await this.update.execute(tenantId, conversationId, change, { userId: user.id, name: user.name });
    return { pipeline: toStateView(state) };
  }
}
