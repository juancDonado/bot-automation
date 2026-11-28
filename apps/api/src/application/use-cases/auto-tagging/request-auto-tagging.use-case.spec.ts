import {
  AUTO_TAG_BACKFILL_DAYS,
  AUTO_TAG_BACKFILL_LIMIT,
  type ConversationTag,
  type ConversationTagRepositoryPort,
} from '../../../domain';
import { RequestAutoTaggingUseCase } from './request-auto-tagging.use-case';

const NOW = new Date('2026-11-28T12:00:00Z');
const CREDITO: ConversationTag = { id: 't_credito', name: 'Crédito', color: 'blue', aiDescription: 'Cuotas' };

describe('RequestAutoTaggingUseCase', () => {
  let tags: { listForAutoTagging: jest.Mock; recentConversationIds: jest.Mock };
  let queue: { afterSilence: jest.Mock; now: jest.Mock };
  let useCase: RequestAutoTaggingUseCase;

  beforeEach(() => {
    tags = {
      listForAutoTagging: jest.fn().mockResolvedValue([CREDITO]),
      recentConversationIds: jest.fn().mockResolvedValue(['c1', 'c2', 'c3']),
    };
    queue = { afterSilence: jest.fn(), now: jest.fn().mockResolvedValue(undefined) };
    useCase = new RequestAutoTaggingUseCase(tags as unknown as ConversationTagRepositoryPort, queue, () => NOW);
  });

  it('queues the conversations with activity in the last 90 days, up to 500', async () => {
    expect(AUTO_TAG_BACKFILL_DAYS).toBe(90);
    expect(AUTO_TAG_BACKFILL_LIMIT).toBe(500);

    await expect(useCase.execute('tenant_1')).resolves.toEqual({ queued: 3 });

    expect(tags.recentConversationIds).toHaveBeenCalledWith(
      'tenant_1',
      new Date(NOW.getTime() - 90 * 24 * 60 * 60 * 1000),
      500,
    );
    expect(queue.now).toHaveBeenCalledTimes(3);
    expect(queue.now).toHaveBeenCalledWith({ tenantId: 'tenant_1', conversationId: 'c2', force: true });
  });

  it('refuses when no tag has a description for the bot', async () => {
    tags.listForAutoTagging.mockResolvedValue([]);

    await expect(useCase.execute('tenant_1')).rejects.toMatchObject({ code: 'AUTO_TAG_NOT_READY' });
    expect(queue.now).not.toHaveBeenCalled();
  });
});
