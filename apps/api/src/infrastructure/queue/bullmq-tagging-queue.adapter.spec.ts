import { AUTO_TAG_SILENCE_MS } from '../../domain';
import { BullMqTaggingQueue } from './bullmq-tagging-queue.adapter';
import { AUTO_TAG_CONVERSATION_JOB } from './queue-names.constant';

const JOB = { tenantId: 'tenant_1', conversationId: 'conv_1' };

describe('BullMqTaggingQueue', () => {
  let queue: { add: jest.Mock };
  let adapter: BullMqTaggingQueue;

  beforeEach(() => {
    queue = { add: jest.fn().mockResolvedValue(undefined) };
    adapter = new BullMqTaggingQueue(queue);
  });

  it('classifies after 10 minutes of silence, pushing the wait back with every new message', async () => {
    expect(AUTO_TAG_SILENCE_MS).toBe(10 * 60_000);

    await adapter.afterSilence(JOB);

    expect(queue.add).toHaveBeenCalledWith(AUTO_TAG_CONVERSATION_JOB, JOB, {
      delay: AUTO_TAG_SILENCE_MS,
      deduplication: {
        id: 'autotag-conv_1',
        ttl: AUTO_TAG_SILENCE_MS,
        extend: true,
        replace: true,
        keepLastIfActive: true,
      },
      attempts: 3,
      backoff: { type: 'exponential', delay: 30_000 },
      removeOnComplete: true,
      removeOnFail: 100,
    });
  });

  it('classifies right away on demand, replacing a pending wait', async () => {
    await adapter.now(JOB);

    expect(queue.add).toHaveBeenCalledWith(AUTO_TAG_CONVERSATION_JOB, JOB, {
      delay: 0,
      deduplication: { id: 'autotag-conv_1', replace: true, keepLastIfActive: true },
      attempts: 3,
      backoff: { type: 'exponential', delay: 30_000 },
      removeOnComplete: true,
      removeOnFail: 100,
    });
  });
});
