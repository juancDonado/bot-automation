import { Processor, WorkerHost } from '@nestjs/bullmq';
import { type Job, UnrecoverableError } from 'bullmq';
import { AutoTagConversationUseCase } from '../../application';
import { AIEngineError, type TaggingJob } from '../../domain';
import { TAGGING_QUEUE } from './queue-names.constant';

/** Classifies a conversation with the company's tags in the background (few at a time: each one is an AI call). */
@Processor(TAGGING_QUEUE, { concurrency: 2 })
export class TaggingProcessor extends WorkerHost {
  constructor(private readonly autoTag: AutoTagConversationUseCase) {
    super();
  }

  async process(job: Job<TaggingJob>): Promise<void> {
    const { tenantId, conversationId, force = false } = job.data;
    try {
      // NO_TAGS / NOTHING_NEW / NOT_FOUND: nothing to do, and retrying will not change it.
      await this.autoTag.execute({ tenantId, conversationId, force });
    } catch (error) {
      if (error instanceof AIEngineError && !error.retryable) throw new UnrecoverableError(error.message);
      throw error;
    }
  }
}
