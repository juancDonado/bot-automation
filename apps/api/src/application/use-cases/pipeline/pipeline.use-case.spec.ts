import { DomainError, type PipelineBoardColumnData, type PortalConversationQueryPort } from '../../../domain';
import { aStage, DEFAULT_PIPELINE, pipelineRepositoryMock } from '../../../testing/pipeline-fixtures';
import { ConversationNotFoundError } from '../../errors/application.error';
import {
  PipelineStageLockedError,
  PipelineStageNotEmptyError,
  PipelineStageNotFoundError,
} from '../../errors/portal.errors';
import {
  EnterPipelineOnLeadUseCase,
  GetPipelineBoardUseCase,
  ManagePipelineStagesUseCase,
  UpdateConversationPipelineUseCase,
} from './pipeline.use-case';

const ANA = { userId: 'user_1', name: 'Ana' };
const NOW = new Date('2026-11-26T12:00:00Z');

describe('ManagePipelineStagesUseCase', () => {
  it('lists the open stages by position, then won, then lost', async () => {
    const useCase = new ManagePipelineStagesUseCase(pipelineRepositoryMock());

    const stages = await useCase.list('tenant_1');

    expect(stages.map((stage) => stage.id)).toEqual(['st_new', 'st_contacted', 'st_proposal', 'st_won', 'st_lost']);
  });

  it('adds a stage after the last open one, with a clean name', async () => {
    const pipeline = pipelineRepositoryMock();
    const created = aStage({ id: 'st_quote', name: 'Cotización', preset: null, position: 3 });
    pipeline.createStage.mockResolvedValue(created);

    await expect(
      new ManagePipelineStagesUseCase(pipeline).create('tenant_1', { name: '  Cotización ', color: 'blue' }),
    ).resolves.toBe(created);
    expect(pipeline.createStage).toHaveBeenCalledWith('tenant_1', { name: 'Cotización', color: 'blue' }, 3);
  });

  it('refuses a stage beyond the limit of open stages', async () => {
    const open = Array.from({ length: 10 }, (_, index) => aStage({ id: `st_${index}`, position: index }));
    const pipeline = pipelineRepositoryMock([...open, ...DEFAULT_PIPELINE.filter((stage) => stage.kind !== 'OPEN')]);

    await expect(
      new ManagePipelineStagesUseCase(pipeline).create('tenant_1', { name: 'Otra', color: 'blue' }),
    ).rejects.toMatchObject({ code: 'PIPELINE_STAGE_LIMIT' });
    expect(pipeline.createStage).not.toHaveBeenCalled();
  });

  it('says so when renaming a stage of another company', async () => {
    const pipeline = pipelineRepositoryMock();
    pipeline.updateStage.mockResolvedValue(null);

    await expect(
      new ManagePipelineStagesUseCase(pipeline).update('tenant_1', 'st_other', { name: 'X', color: 'red' }),
    ).rejects.toThrow(PipelineStageNotFoundError);
  });

  it('reorders the open stages only when the list names each of them once', async () => {
    const pipeline = pipelineRepositoryMock();
    const useCase = new ManagePipelineStagesUseCase(pipeline);

    await useCase.reorder('tenant_1', ['st_proposal', 'st_new', 'st_contacted']);
    expect(pipeline.reorderStages).toHaveBeenCalledWith('tenant_1', ['st_proposal', 'st_new', 'st_contacted']);

    for (const ids of [
      ['st_new', 'st_contacted'],
      ['st_new', 'st_new', 'st_proposal'],
      ['st_new', 'st_contacted', 'st_won'],
    ]) {
      await expect(useCase.reorder('tenant_1', ids)).rejects.toThrow(DomainError);
    }
  });

  it('deletes an empty open stage', async () => {
    const pipeline = pipelineRepositoryMock();

    await new ManagePipelineStagesUseCase(pipeline).remove('tenant_1', 'st_contacted', null, ANA);

    expect(pipeline.removeStage).toHaveBeenCalledWith('tenant_1', 'st_contacted', null, ANA);
  });

  it('moves the conversations of a deleted stage where the owner says', async () => {
    const pipeline = pipelineRepositoryMock();
    pipeline.conversationsInStage.mockResolvedValue(4);

    await new ManagePipelineStagesUseCase(pipeline).remove('tenant_1', 'st_contacted', 'st_proposal', ANA);

    expect(pipeline.removeStage).toHaveBeenCalledWith(
      'tenant_1',
      'st_contacted',
      expect.objectContaining({ id: 'st_proposal' }),
      ANA,
    );
  });

  it('asks where to move the conversations of a stage that holds some', async () => {
    const pipeline = pipelineRepositoryMock();
    pipeline.conversationsInStage.mockResolvedValue(4);

    await expect(
      new ManagePipelineStagesUseCase(pipeline).remove('tenant_1', 'st_contacted', null, ANA),
    ).rejects.toThrow(PipelineStageNotEmptyError);
    expect(pipeline.removeStage).not.toHaveBeenCalled();
  });

  it('never deletes won, lost or the last open stage', async () => {
    const useCase = new ManagePipelineStagesUseCase(pipelineRepositoryMock());
    await expect(useCase.remove('tenant_1', 'st_won', null, ANA)).rejects.toThrow(PipelineStageLockedError);
    await expect(useCase.remove('tenant_1', 'st_lost', null, ANA)).rejects.toThrow(PipelineStageLockedError);

    const lonely = new ManagePipelineStagesUseCase(
      pipelineRepositoryMock(DEFAULT_PIPELINE.filter((stage) => stage.kind !== 'OPEN' || stage.id === 'st_new')),
    );
    await expect(lonely.remove('tenant_1', 'st_new', null, ANA)).rejects.toThrow(PipelineStageLockedError);
  });

  it('refuses to move conversations to an unknown stage or to the one being deleted', async () => {
    const useCase = new ManagePipelineStagesUseCase(pipelineRepositoryMock());
    await expect(useCase.remove('tenant_1', 'st_contacted', 'st_other', ANA)).rejects.toThrow(
      PipelineStageNotFoundError,
    );
    await expect(useCase.remove('tenant_1', 'st_contacted', 'st_contacted', ANA)).rejects.toThrow(
      PipelineStageNotFoundError,
    );
  });
});

describe('UpdateConversationPipelineUseCase', () => {
  it('moves the conversation to a stage of the company', async () => {
    const pipeline = pipelineRepositoryMock();
    const moved = { stageId: 'st_proposal', dealValue: null, stageChangedAt: NOW, lossReason: null, lossNote: null };
    pipeline.moveConversation.mockResolvedValue(moved);

    await expect(
      new UpdateConversationPipelineUseCase(pipeline).execute('tenant_1', 'conv_1', { stageId: 'st_proposal' }, ANA),
    ).resolves.toEqual(moved);
    expect(pipeline.moveConversation).toHaveBeenCalledWith(
      'tenant_1',
      'conv_1',
      expect.objectContaining({ id: 'st_proposal' }),
      ANA,
      null,
    );
  });

  it('takes it out of the pipeline with a null stage', async () => {
    const pipeline = pipelineRepositoryMock();
    pipeline.conversationState.mockResolvedValue({
      stageId: 'st_new',
      dealValue: '10.00',
      stageChangedAt: NOW,
      lossReason: null,
      lossNote: null,
    });
    pipeline.moveConversation.mockResolvedValue({
      stageId: null,
      dealValue: '10.00',
      stageChangedAt: null,
      lossReason: null,
      lossNote: null,
    });

    await new UpdateConversationPipelineUseCase(pipeline).execute('tenant_1', 'conv_1', { stageId: null }, ANA);

    expect(pipeline.moveConversation).toHaveBeenCalledWith('tenant_1', 'conv_1', null, ANA, null);
  });

  it('leaves no mark when the stage does not change', async () => {
    const pipeline = pipelineRepositoryMock();
    pipeline.conversationState.mockResolvedValue({
      stageId: 'st_new',
      dealValue: null,
      stageChangedAt: NOW,
      lossReason: null,
      lossNote: null,
    });

    await new UpdateConversationPipelineUseCase(pipeline).execute('tenant_1', 'conv_1', { stageId: 'st_new' }, ANA);

    expect(pipeline.moveConversation).not.toHaveBeenCalled();
  });

  it('stores the deal value with two decimals, or clears it', async () => {
    const pipeline = pipelineRepositoryMock();
    const useCase = new UpdateConversationPipelineUseCase(pipeline);

    await expect(useCase.execute('tenant_1', 'conv_1', { dealValue: '1200' }, ANA)).resolves.toMatchObject({
      dealValue: '1200.00',
    });
    expect(pipeline.setDealValue).toHaveBeenCalledWith('tenant_1', 'conv_1', '1200.00');

    pipeline.conversationState.mockResolvedValue({
      stageId: 'st_new',
      dealValue: '1200.00',
      stageChangedAt: NOW,
      lossReason: null,
      lossNote: null,
    });
    await useCase.execute('tenant_1', 'conv_1', { dealValue: null }, ANA);
    expect(pipeline.setDealValue).toHaveBeenLastCalledWith('tenant_1', 'conv_1', null);
  });

  it('rejects an invalid value before touching anything', async () => {
    const pipeline = pipelineRepositoryMock();

    await expect(
      new UpdateConversationPipelineUseCase(pipeline).execute('tenant_1', 'conv_1', { dealValue: '-5' }, ANA),
    ).rejects.toThrow(DomainError);
    expect(pipeline.conversationState).not.toHaveBeenCalled();
  });

  it('says so for a conversation or a stage of another company', async () => {
    const pipeline = pipelineRepositoryMock();
    const useCase = new UpdateConversationPipelineUseCase(pipeline);

    await expect(useCase.execute('tenant_1', 'conv_1', { stageId: 'st_other' }, ANA)).rejects.toThrow(
      PipelineStageNotFoundError,
    );
    pipeline.conversationState.mockResolvedValue(null);
    await expect(useCase.execute('tenant_1', 'conv_x', { stageId: 'st_new' }, ANA)).rejects.toThrow(
      ConversationNotFoundError,
    );
  });
});

describe('UpdateConversationPipelineUseCase — loss reason', () => {
  const LOST_STATE = {
    stageId: 'st_lost',
    dealValue: null,
    stageChangedAt: NOW,
    lossReason: 'PRICE' as const,
    lossNote: null,
  };

  it('moves a deal to the lost stage with its reason and note', async () => {
    const pipeline = pipelineRepositoryMock();
    pipeline.moveConversation.mockResolvedValue(LOST_STATE);

    await new UpdateConversationPipelineUseCase(pipeline).execute(
      'tenant_1',
      'conv_1',
      { stageId: 'st_lost', lossReason: 'COMPETITOR', lossNote: ' Eligió a otro ' },
      ANA,
    );

    expect(pipeline.moveConversation).toHaveBeenCalledWith(
      'tenant_1',
      'conv_1',
      expect.objectContaining({ id: 'st_lost' }),
      ANA,
      { reason: 'COMPETITOR', note: 'Eligió a otro' },
    );
  });

  it('refuses to lose a deal without a reason', async () => {
    const pipeline = pipelineRepositoryMock();

    await expect(
      new UpdateConversationPipelineUseCase(pipeline).execute('tenant_1', 'conv_1', { stageId: 'st_lost' }, ANA),
    ).rejects.toMatchObject({ code: 'LOSS_REASON_REQUIRED' });
    expect(pipeline.moveConversation).not.toHaveBeenCalled();
  });

  it('refuses a reason for a stage that is not the lost one', async () => {
    const pipeline = pipelineRepositoryMock();

    await expect(
      new UpdateConversationPipelineUseCase(pipeline).execute(
        'tenant_1',
        'conv_1',
        { stageId: 'st_won', lossReason: 'PRICE' },
        ANA,
      ),
    ).rejects.toMatchObject({ code: 'INVALID_INPUT' });
  });

  it('corrects the reason of a deal already lost, keeping its note', async () => {
    const pipeline = pipelineRepositoryMock();
    pipeline.conversationState.mockResolvedValue({ ...LOST_STATE, lossNote: 'Muy caro' });

    const state = await new UpdateConversationPipelineUseCase(pipeline).execute(
      'tenant_1',
      'conv_1',
      { lossReason: 'NOT_NOW' },
      ANA,
    );

    expect(pipeline.setLoss).toHaveBeenCalledWith('tenant_1', 'conv_1', { reason: 'NOT_NOW', note: 'Muy caro' });
    expect(pipeline.moveConversation).not.toHaveBeenCalled();
    expect(state).toMatchObject({ lossReason: 'NOT_NOW', lossNote: 'Muy caro' });
  });

  it('refuses a reason alone for a deal that is not lost', async () => {
    const pipeline = pipelineRepositoryMock();

    await expect(
      new UpdateConversationPipelineUseCase(pipeline).execute('tenant_1', 'conv_1', { lossReason: 'PRICE' }, ANA),
    ).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    expect(pipeline.setLoss).not.toHaveBeenCalled();
  });
});

describe('GetPipelineBoardUseCase', () => {
  it('asks one column per stage, won and lost limited to the last 30 days', async () => {
    const pipelineBoard = jest.fn<
      Promise<PipelineBoardColumnData[]>,
      Parameters<PortalConversationQueryPort['pipelineBoard']>
    >((_tenantId, columns) =>
      Promise.resolve(
        columns.map((column) => ({ stageId: column.stageId, count: 1, totalValue: '5.00', conversations: [] })),
      ),
    );
    const useCase = new GetPipelineBoardUseCase(
      pipelineRepositoryMock(),
      { pipelineBoard } as unknown as PortalConversationQueryPort,
      () => NOW,
    );

    const board = await useCase.execute('tenant_1', { tagId: 'tag_vip' });

    const since = new Date('2026-10-27T12:00:00Z');
    expect(pipelineBoard).toHaveBeenCalledWith(
      'tenant_1',
      [
        { stageId: 'st_new', closedSince: null },
        { stageId: 'st_contacted', closedSince: null },
        { stageId: 'st_proposal', closedSince: null },
        { stageId: 'st_won', closedSince: since },
        { stageId: 'st_lost', closedSince: since },
      ],
      { tagId: 'tag_vip' },
    );
    expect(board.closedSince).toEqual(since);
    expect(board.columns.map((column) => [column.stage.id, column.count])).toEqual([
      ['st_new', 1],
      ['st_contacted', 1],
      ['st_proposal', 1],
      ['st_won', 1],
      ['st_lost', 1],
    ]);
  });
});

describe('EnterPipelineOnLeadUseCase', () => {
  it('enters the first open stage', async () => {
    const pipeline = pipelineRepositoryMock();

    await new EnterPipelineOnLeadUseCase(pipeline).execute('tenant_1', 'conv_1');

    expect(pipeline.enterIfOutside).toHaveBeenCalledWith(
      'tenant_1',
      'conv_1',
      expect.objectContaining({ id: 'st_new' }),
    );
  });

  it('never throws when the pipeline cannot be read', async () => {
    const pipeline = pipelineRepositoryMock();
    pipeline.stages.mockRejectedValue(new Error('db down'));

    await expect(new EnterPipelineOnLeadUseCase(pipeline).execute('tenant_1', 'conv_1')).resolves.toBeUndefined();
    expect(pipeline.enterIfOutside).not.toHaveBeenCalled();
  });
});
