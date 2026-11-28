import { BadRequestException } from '@nestjs/common';
import type {
  GetPipelineBoardUseCase,
  ManagePipelineStagesUseCase,
  UpdateConversationPipelineUseCase,
} from '../../../application';
import { aUser } from '../../../testing/portal-fixtures';
import { aStage } from '../../../testing/pipeline-fixtures';
import { PipelineController } from './pipeline.controller';

const STAGE = aStage();
const CHANGED_AT = new Date('2026-11-26T12:00:00Z');
const ANA = aUser({ id: 'user_1', name: 'Ana' });

describe('PipelineController', () => {
  let stages: { list: jest.Mock; create: jest.Mock; update: jest.Mock; reorder: jest.Mock; remove: jest.Mock };
  let board: { execute: jest.Mock };
  let update: { execute: jest.Mock };
  let controller: PipelineController;

  beforeEach(() => {
    stages = {
      list: jest.fn().mockResolvedValue([STAGE]),
      create: jest.fn().mockResolvedValue(STAGE),
      update: jest.fn().mockResolvedValue(STAGE),
      reorder: jest.fn().mockResolvedValue([STAGE]),
      remove: jest.fn().mockResolvedValue(undefined),
    };
    board = { execute: jest.fn() };
    update = {
      execute: jest.fn().mockResolvedValue({ stageId: 'st_new', dealValue: '10.00', stageChangedAt: CHANGED_AT }),
    };
    controller = new PipelineController(
      stages as unknown as ManagePipelineStagesUseCase,
      board as unknown as GetPipelineBoardUseCase,
      update as unknown as UpdateConversationPipelineUseCase,
    );
  });

  it('lists, creates, renames, reorders and deletes stages', async () => {
    await expect(controller.list('tenant_1')).resolves.toEqual({ stages: [STAGE] });
    await expect(controller.create('tenant_1', { name: 'Cotización', color: 'blue' })).resolves.toEqual({
      stage: STAGE,
    });
    await controller.rename('tenant_1', 'st_new', { name: 'Nuevos', color: 'green' });
    await controller.reorder('tenant_1', { stageIds: ['st_new'] });
    await controller.remove('tenant_1', 'st_new', { moveTo: 'st_won' }, ANA);

    expect(stages.update).toHaveBeenCalledWith('tenant_1', 'st_new', { name: 'Nuevos', color: 'green' });
    expect(stages.reorder).toHaveBeenCalledWith('tenant_1', ['st_new']);
    expect(stages.remove).toHaveBeenCalledWith('tenant_1', 'st_new', 'st_won', { userId: 'user_1', name: 'Ana' });
  });

  it('serializes the board with ISO dates', async () => {
    board.execute.mockResolvedValue({
      closedSince: CHANGED_AT,
      columns: [{ stage: STAGE, count: 0, totalValue: '0.00', conversations: [] }],
    });

    await expect(controller.getBoard('tenant_1', { assigneeId: 'user_1' })).resolves.toEqual({
      closedSince: CHANGED_AT.toISOString(),
      columns: [{ stage: STAGE, count: 0, totalValue: '0.00', conversations: [] }],
    });
    expect(board.execute).toHaveBeenCalledWith('tenant_1', { assigneeId: 'user_1' });
  });

  it('moves a conversation and answers where it stands', async () => {
    await expect(controller.move('tenant_1', 'conv_1', { stageId: 'st_new', dealValue: '10' }, ANA)).resolves.toEqual({
      pipeline: { stageId: 'st_new', dealValue: '10.00', stageChangedAt: CHANGED_AT.toISOString() },
    });
    expect(update.execute).toHaveBeenCalledWith(
      'tenant_1',
      'conv_1',
      { stageId: 'st_new', dealValue: '10' },
      { userId: 'user_1', name: 'Ana' },
    );
  });

  it('passes the loss reason and note along', async () => {
    await controller.move('tenant_1', 'conv_1', { stageId: 'st_lost', lossReason: 'PRICE', lossNote: 'Caro' }, ANA);

    expect(update.execute).toHaveBeenCalledWith(
      'tenant_1',
      'conv_1',
      { stageId: 'st_lost', lossReason: 'PRICE', lossNote: 'Caro' },
      { userId: 'user_1', name: 'Ana' },
    );
  });

  it.each([
    [
      'an unknown loss reason',
      () => controller.move('tenant_1', 'conv_1', { stageId: 'st_lost', lossReason: 'BORED' }, ANA),
    ],
    ['a stage without a name', () => controller.create('tenant_1', { color: 'green' })],
    ['a stage with an off-palette color', () => controller.create('tenant_1', { name: 'X', color: 'teal' })],
    ['an order that is not a list', () => controller.reorder('tenant_1', { stageIds: 'st_new' })],
    ['a pipeline change with nothing to change', () => controller.move('tenant_1', 'conv_1', {}, ANA)],
    [
      'a pipeline change with an extra field',
      () => controller.move('tenant_1', 'conv_1', { stageId: 'x', note: 'y' }, ANA),
    ],
  ])('rejects %s', async (_label, run) => {
    await expect(run()).rejects.toThrow(BadRequestException);
  });
});
