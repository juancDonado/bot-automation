import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { TAGGING_QUEUE_PORT } from '../../application/ports/injection-tokens';
import { BullMqTaggingQueue } from './bullmq-tagging-queue.adapter';
import { TAGGING_QUEUE } from './queue-names.constant';

/** Producer side of the auto-tagging queue (inbound messages and the portal enqueue; QueueModule runs the worker). */
@Module({
  imports: [BullModule.registerQueue({ name: TAGGING_QUEUE })],
  providers: [{ provide: TAGGING_QUEUE_PORT, useClass: BullMqTaggingQueue }],
  exports: [TAGGING_QUEUE_PORT],
})
export class TaggingQueueModule {}
