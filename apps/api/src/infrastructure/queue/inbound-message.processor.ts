import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import { UnrecoverableError } from 'bullmq';
import type { NormalizedMessage } from '../../domain';
import { AIEngineError, ChannelDeliveryError } from '../../domain';
import { ProcessInboundMessageUseCase } from '../../application';
import { INBOUND_MESSAGES_QUEUE } from './queue-names.constant';

/**
 * BullMQ serializes job data through JSON, so Date fields round-trip as
 * strings. This is the one place that has to know that and repair it before
 * handing the payload back to the domain-typed use case.
 */
function reviveNormalizedMessage(payload: NormalizedMessage): NormalizedMessage {
  return { ...payload, timestamp: new Date(payload.timestamp) };
}

/**
 * Translates domain failures into BullMQ semantics: a channel or AI provider
 * rejection that cannot succeed on retry (invalid token, unknown model, bad
 * request...) becomes an UnrecoverableError, which makes BullMQ fail the job
 * right away instead of spending its remaining attempts. Anything else is
 * retried as usual.
 */
export function toQueueError(error: unknown): unknown {
  if ((error instanceof ChannelDeliveryError || error instanceof AIEngineError) && !error.retryable) {
    return new UnrecoverableError(error.message);
  }
  return error;
}

@Processor(INBOUND_MESSAGES_QUEUE)
export class InboundMessageProcessor extends WorkerHost {
  private readonly logger = new Logger(InboundMessageProcessor.name);

  constructor(private readonly processInboundMessage: ProcessInboundMessageUseCase) {
    super();
  }

  async process(job: Job<NormalizedMessage>): Promise<void> {
    const message = reviveNormalizedMessage(job.data);
    try {
      const result = await this.processInboundMessage.execute({ message });
      this.logger.log(
        `Processed inbound message ${message.id} (conversation ${result.conversationId}): ${result.outcome}${
          result.reason ? ` — ${result.reason}` : ''
        }`,
      );
    } catch (error) {
      const queueError = toQueueError(error);
      const reason = error instanceof Error ? error.message : String(error);
      if (queueError instanceof UnrecoverableError) {
        this.logger.error(
          `Inbound message ${message.id} (tenant ${message.tenantId}) failed permanently, not retrying: ${reason}`,
        );
      } else {
        this.logger.warn(
          `Inbound message ${message.id} (tenant ${message.tenantId}) failed on attempt ${job.attemptsMade + 1}: ${reason}`,
        );
      }
      throw queueError;
    }
  }
}
