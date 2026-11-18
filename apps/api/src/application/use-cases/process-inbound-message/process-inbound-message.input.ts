import type { NormalizedMessage } from '../../../domain';

export interface ProcessInboundMessageInput {
  readonly message: NormalizedMessage;
}
