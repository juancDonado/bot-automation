import { Inject, Injectable } from '@nestjs/common';
import type { InboundMessageQueuePort, NormalizedMessage } from '../../../domain';
import { INBOUND_MESSAGE_QUEUE_PORT } from '../../ports/injection-tokens';

/**
 * Fast path invoked directly by the webhook controller. Its only job is to
 * get the normalized messages onto the queue so the HTTP response to Meta
 * returns immediately; all heavy lifting happens in ProcessInboundMessageUseCase.
 */
@Injectable()
export class EnqueueInboundMessagesUseCase {
  constructor(@Inject(INBOUND_MESSAGE_QUEUE_PORT) private readonly inboundQueue: InboundMessageQueuePort) {}

  async execute(messages: readonly NormalizedMessage[]): Promise<void> {
    await Promise.all(messages.map((message) => this.inboundQueue.enqueue(message)));
  }
}
