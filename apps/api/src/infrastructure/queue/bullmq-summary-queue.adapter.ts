import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import type { Queue } from 'bullmq';
import type { SummaryJob, SummaryQueuePort } from '../../domain';
import { SUMMARIES_QUEUE, SUMMARIZE_CONVERSATION_JOB } from './queue-names.constant';

@Injectable()
export class BullMqSummaryQueue implements SummaryQueuePort {
  constructor(@InjectQueue(SUMMARIES_QUEUE) private readonly queue: Pick<Queue<SummaryJob>, 'add'>) {}

  async enqueue(job: SummaryJob): Promise<void> {
    await this.queue.add(SUMMARIZE_CONVERSATION_JOB, job, {
      // BullMQ rejects ":" in custom ids.
      jobId: `summary-${job.conversationId}-${Date.now()}`,
      // Lets the inbound job finish writing the hand-off (tool log, farewell) before summarizing.
      delay: 5_000,
      // First try + 2 retries.
      attempts: 3,
      backoff: { type: 'exponential', delay: 10_000 },
      removeOnComplete: true,
      removeOnFail: 100,
    });
  }
}
