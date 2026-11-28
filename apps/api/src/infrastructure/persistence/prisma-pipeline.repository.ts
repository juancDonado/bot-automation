import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PipelineStageNameTakenError } from '../../application';
import {
  type ConversationPipelineState,
  DEFAULT_STAGES,
  isStagePreset,
  isTagColor,
  type Loss,
  type PipelineActor,
  type PipelineRepositoryPort,
  type PipelineStage,
  type PipelineStageData,
} from '../../domain';
import { PrismaService } from '../prisma/prisma.service';

const STAGE_SELECT = { id: true, name: true, preset: true, color: true, kind: true, position: true } as const;
const STATE_SELECT = {
  pipelineStageId: true,
  dealValue: true,
  stageChangedAt: true,
  lossReason: true,
  lossNote: true,
} as const;

type StageRow = Prisma.PipelineStageGetPayload<{ select: typeof STAGE_SELECT }>;
type StateRow = Prisma.ConversationGetPayload<{ select: typeof STATE_SELECT }>;

function toStage(row: StageRow): PipelineStage {
  return {
    id: row.id,
    name: row.name,
    preset: isStagePreset(row.preset) ? row.preset : null,
    color: isTagColor(row.color) ? row.color : 'gray',
    kind: row.kind,
    position: row.position,
  };
}

function toState(row: StateRow): ConversationPipelineState {
  return {
    stageId: row.pipelineStageId,
    dealValue: row.dealValue?.toFixed(2) ?? null,
    stageChangedAt: row.stageChangedAt,
    lossReason: row.lossReason,
    lossNote: row.lossNote,
  };
}

function isNameTaken(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

/** The chat mark of a move: stage and actor as they are now. */
function stageEvent(
  tenantId: string,
  conversationId: string,
  stage: PipelineStage | null,
  actor: PipelineActor,
  loss: Loss | null = null,
): Prisma.ConversationStageEventCreateManyInput {
  return {
    tenantId,
    conversationId,
    toStageName: stage?.name ?? null,
    toStagePreset: stage?.preset ?? null,
    toStageKind: stage?.kind ?? null,
    lossReason: loss?.reason ?? null,
    lossNote: loss?.note ?? null,
    actorUserId: actor?.userId ?? null,
    actorName: actor?.name ?? null,
  };
}

@Injectable()
export class PrismaPipelineRepository implements PipelineRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async stages(tenantId: string): Promise<readonly PipelineStage[]> {
    const rows = await this.prisma.pipelineStage.findMany({ where: { tenantId }, select: STAGE_SELECT });
    if (rows.length > 0) return rows.map(toStage);
    // First read of this company's pipeline: the defaults. Unique (tenantId, preset) keeps two
    // concurrent first reads from creating them twice.
    await this.prisma.pipelineStage.createMany({
      data: DEFAULT_STAGES.map((stage) => ({ tenantId, ...stage })),
      skipDuplicates: true,
    });
    return (await this.prisma.pipelineStage.findMany({ where: { tenantId }, select: STAGE_SELECT })).map(toStage);
  }

  async createStage(tenantId: string, data: PipelineStageData, position: number): Promise<PipelineStage> {
    try {
      return toStage(
        await this.prisma.pipelineStage.create({
          data: { tenantId, ...data, kind: 'OPEN', position },
          select: STAGE_SELECT,
        }),
      );
    } catch (error) {
      if (isNameTaken(error)) throw new PipelineStageNameTakenError(data.name);
      throw error;
    }
  }

  async updateStage(tenantId: string, stageId: string, data: PipelineStageData): Promise<PipelineStage | null> {
    try {
      const { count } = await this.prisma.pipelineStage.updateMany({ where: { id: stageId, tenantId }, data });
      if (count === 0) return null;
    } catch (error) {
      if (isNameTaken(error)) throw new PipelineStageNameTakenError(data.name);
      throw error;
    }
    const row = await this.prisma.pipelineStage.findFirst({ where: { id: stageId, tenantId }, select: STAGE_SELECT });
    return row ? toStage(row) : null;
  }

  async reorderStages(tenantId: string, openStageIds: readonly string[]): Promise<void> {
    await this.prisma.$transaction(
      openStageIds.map((id, position) =>
        this.prisma.pipelineStage.updateMany({ where: { id, tenantId, kind: 'OPEN' }, data: { position } }),
      ),
    );
  }

  conversationsInStage(tenantId: string, stageId: string): Promise<number> {
    return this.prisma.conversation.count({ where: { tenantId, pipelineStageId: stageId } });
  }

  async removeStage(
    tenantId: string,
    stageId: string,
    moveTo: PipelineStage | null,
    actor: PipelineActor,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      if (moveTo) {
        const moved = await tx.conversation.findMany({
          where: { tenantId, pipelineStageId: stageId },
          select: { id: true },
        });
        await tx.conversation.updateMany({
          where: { tenantId, pipelineStageId: stageId },
          // Moved by a deletion: no loss reason, even into the lost stage.
          data: { pipelineStageId: moveTo.id, stageChangedAt: new Date(), lossReason: null, lossNote: null },
        });
        await tx.conversationStageEvent.createMany({
          data: moved.map(({ id }) => stageEvent(tenantId, id, moveTo, actor)),
        });
      }
      await tx.pipelineStage.deleteMany({ where: { id: stageId, tenantId } });
    });
  }

  async conversationState(tenantId: string, conversationId: string): Promise<ConversationPipelineState | null> {
    const row = await this.prisma.conversation.findFirst({
      where: { id: conversationId, tenantId },
      select: STATE_SELECT,
    });
    return row ? toState(row) : null;
  }

  async moveConversation(
    tenantId: string,
    conversationId: string,
    stage: PipelineStage | null,
    actor: PipelineActor,
    loss: Loss | null,
  ): Promise<ConversationPipelineState> {
    const [row] = await this.prisma.$transaction([
      this.prisma.conversation.update({
        where: { id: conversationId, tenantId },
        data: {
          pipelineStageId: stage?.id ?? null,
          stageChangedAt: stage ? new Date() : null,
          lossReason: loss?.reason ?? null,
          lossNote: loss?.note ?? null,
        },
        select: STATE_SELECT,
      }),
      this.prisma.conversationStageEvent.create({ data: stageEvent(tenantId, conversationId, stage, actor, loss) }),
    ]);
    return toState(row);
  }

  async setLoss(tenantId: string, conversationId: string, loss: Loss): Promise<void> {
    await this.prisma.conversation.updateMany({
      where: { id: conversationId, tenantId },
      data: { lossReason: loss.reason, lossNote: loss.note },
    });
  }

  async setDealValue(tenantId: string, conversationId: string, dealValue: string | null): Promise<void> {
    await this.prisma.conversation.updateMany({ where: { id: conversationId, tenantId }, data: { dealValue } });
  }

  async enterIfOutside(tenantId: string, conversationId: string, stage: PipelineStage): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      // Conditional: a person who already placed it (or two leads at once) is never overridden.
      const { count } = await tx.conversation.updateMany({
        where: { id: conversationId, tenantId, pipelineStageId: null },
        data: { pipelineStageId: stage.id, stageChangedAt: new Date() },
      });
      if (count === 0) return false;
      await tx.conversationStageEvent.create({ data: stageEvent(tenantId, conversationId, stage, null) });
      return true;
    });
  }
}
