import type { NormalizedMessage } from '../messaging/normalized-message.interface';

/**
 * Decouples webhook receipt from processing so Meta's webhook timeout never
 * waits on tenant lookup, AI decision or tool execution. Implemented by a
 * BullMQ adapter in infrastructure.
 */
export interface InboundMessageQueuePort {
  enqueue(message: NormalizedMessage): Promise<void>;
}
