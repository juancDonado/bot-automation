import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import type { JobsOptions, Queue } from 'bullmq';
import { AUTO_TAG_SILENCE_MS, type TaggingJob, type TaggingQueuePort } from '../../domain';
import { AUTO_TAG_CONVERSATION_JOB, TAGGING_QUEUE } from './queue-names.constant';

const RETRIES: JobsOptions = {
  // First try + 2 retries; after that the classification is dropped (it is only a helper).
  attempts: 3,
  backoff: { type: 'exponential', delay: 30_000 },
  removeOnComplete: true,
  removeOnFail: 100,
};

// One pending classification per conversation. BullMQ rejects ":" in ids.
const dedupId = (job: TaggingJob): string => `autotag-${job.conversationId}`;

@Injectable()
export class BullMqTaggingQueue implements TaggingQueuePort {
  constructor(@InjectQueue(TAGGING_QUEUE) private readonly queue: Pick<Queue<TaggingJob>, 'add'>) {}

  async afterSilence(job: TaggingJob): Promise<void> {
    // Debounce: every new message replaces the pending job and restarts the wait.
    await this.queue.add(AUTO_TAG_CONVERSATION_JOB, job, {
      delay: AUTO_TAG_SILENCE_MS,
      // keepLastIfActive: a message that arrives while a classification runs is queued again after it.
      deduplication: {
        id: dedupId(job),
        ttl: AUTO_TAG_SILENCE_MS,
        extend: true,
        replace: true,
        keepLastIfActive: true,
      },
      ...RETRIES,
    });
  }

  async now(job: TaggingJob): Promise<void> {
    await this.queue.add(AUTO_TAG_CONVERSATION_JOB, job, {
      delay: 0,
      deduplication: { id: dedupId(job), replace: true, keepLastIfActive: true },
      ...RETRIES,
    });
  }
}
