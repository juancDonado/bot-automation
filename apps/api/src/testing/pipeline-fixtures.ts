import type { PipelineRepositoryPort, PipelineStage } from '../domain';

/** Test-only pipeline builders. Excluded from the build (tsconfig.build.json). */

export function aStage(overrides: Partial<PipelineStage> = {}): PipelineStage {
  return { id: 'st_new', name: null, preset: 'new', color: 'blue', kind: 'OPEN', position: 0, ...overrides };
}

/** The default pipeline: three open stages, won and lost (shuffled, as the database may return them). */
export const DEFAULT_PIPELINE: readonly PipelineStage[] = [
  aStage({ id: 'st_won', preset: 'won', color: 'green', kind: 'WON' }),
  aStage({ id: 'st_contacted', preset: 'contacted', color: 'yellow', position: 1 }),
  aStage({ id: 'st_lost', preset: 'lost', color: 'red', kind: 'LOST' }),
  aStage(),
  aStage({ id: 'st_proposal', preset: 'proposal', color: 'purple', position: 2 }),
];

/** Where a conversation outside the pipeline stands. */
export const NOT_IN_PIPELINE = {
  stageId: null,
  dealValue: null,
  stageChangedAt: null,
  lossReason: null,
  lossNote: null,
} as const;

export function pipelineRepositoryMock(
  stages: readonly PipelineStage[] = DEFAULT_PIPELINE,
): jest.Mocked<PipelineRepositoryPort> {
  return {
    stages: jest.fn().mockResolvedValue(stages),
    createStage: jest.fn(),
    updateStage: jest.fn(),
    reorderStages: jest.fn().mockResolvedValue(undefined),
    conversationsInStage: jest.fn().mockResolvedValue(0),
    removeStage: jest.fn().mockResolvedValue(undefined),
    conversationState: jest.fn().mockResolvedValue(NOT_IN_PIPELINE),
    moveConversation: jest.fn(),
    setLoss: jest.fn().mockResolvedValue(undefined),
    setDealValue: jest.fn().mockResolvedValue(undefined),
    enterIfOutside: jest.fn().mockResolvedValue(true),
  };
}
