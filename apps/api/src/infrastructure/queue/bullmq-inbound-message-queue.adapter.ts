import { createHash } from 'node:crypto';
import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import type { JobsOptions, Queue } from 'bullmq';
import type { InboundMessageQueuePort, NormalizedMessage } from '../../domain';
import { INBOUND_MESSAGES_QUEUE, PROCESS_INBOUND_MESSAGE_JOB } from './queue-names.constant';

/**
 * How long a finished job is kept so its jobId keeps deduplicating. Meta
 * redelivers events whose webhook call wasn't acknowledged with a 2xx (and
 * occasionally delivers the same event twice). 24h covers the usual retry
 * spread while bounding the Redis memory spent on finished jobs; a
 * redelivery after the window would be processed again.
 */
const DEDUPLICATION_WINDOW_SECONDS = 24 * 60 * 60;

/**
 * Retries are cheap since replies go through an outbox (a retry resends the
 * pending reply instead of re-running the AI), so they can span a short
 * provider outage: 10s, 20s, 40s, 80s between attempts (~2.5 min in total).
 * Failures that can't succeed on retry skip this (see InboundMessageProcessor).
 */
const JOB_OPTIONS: Omit<JobsOptions, 'jobId'> = {
  attempts: 5,
  backoff: { type: 'exponential', delay: 10_000 },
  removeOnComplete: { age: DEDUPLICATION_WINDOW_SECONDS },
  removeOnFail: { age: DEDUPLICATION_WINDOW_SECONDS, count: 1000 },
};

/**
 * Deterministic per channel event: NormalizedMessage.id is a fresh UUID on
 * every webhook delivery, but (tenant, channel, externalMessageId) identifies
 * the same customer message across retries. BullMQ ignores `add` for a jobId
 * it still holds, so a redelivered message is never processed twice. Hashed
 * because BullMQ rejects custom ids containing ':' and Meta ids are opaque.
 */
export function inboundMessageJobId(message: NormalizedMessage): string {
  return createHash('sha256')
    .update(`${message.tenantId}\n${message.channel}\n${message.externalMessageId}`)
    .digest('hex');
}

@Injectable()
export class BullMqInboundMessageQueue implements InboundMessageQueuePort {
  constructor(@InjectQueue(INBOUND_MESSAGES_QUEUE) private readonly queue: Pick<Queue<NormalizedMessage>, 'add'>) {}

  async enqueue(message: NormalizedMessage): Promise<void> {
    await this.queue.add(PROCESS_INBOUND_MESSAGE_JOB, message, {
      ...JOB_OPTIONS,
      jobId: inboundMessageJobId(message),
    });
  }
}
