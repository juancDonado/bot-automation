import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { SUMMARY_QUEUE_PORT } from '../../application';
import { BullMqSummaryQueue } from './bullmq-summary-queue.adapter';
import { SUMMARIES_QUEUE } from './queue-names.constant';

/** Producer side of the summaries queue (HandoffModule enqueues; QueueModule runs the worker). */
@Module({
  imports: [BullModule.registerQueue({ name: SUMMARIES_QUEUE })],
  providers: [{ provide: SUMMARY_QUEUE_PORT, useClass: BullMqSummaryQueue }],
  exports: [SUMMARY_QUEUE_PORT],
})
export class SummaryQueueModule {}
