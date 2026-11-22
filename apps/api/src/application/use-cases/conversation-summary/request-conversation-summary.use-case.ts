import { Inject, Injectable, Optional } from '@nestjs/common';
import {
  type Clock,
  type ConversationSummaryRecord,
  type ConversationSummaryRepositoryPort,
  systemClock,
} from '../../../domain';
import { CLOCK, CONVERSATION_SUMMARY_REPOSITORY_PORT } from '../../ports/injection-tokens';
import { SummarizeConversationUseCase } from './summarize-conversation.use-case';

/** A summary this recent is returned as is: repeated clicks never hit the company's AI key in bursts. */
export const SUMMARY_COOLDOWN_MS = 60_000;

/** The portal's "Resumir" button: a fresh summary in the name of whoever asked for it. */
@Injectable()
export class RequestConversationSummaryUseCase {
  constructor(
    private readonly summarize: SummarizeConversationUseCase,
    @Inject(CONVERSATION_SUMMARY_REPOSITORY_PORT) private readonly summaries: ConversationSummaryRepositoryPort,
    @Optional() @Inject(CLOCK) private readonly clock: Clock = systemClock,
  ) {}

  async execute(
    tenantId: string,
    conversationId: string,
    actor: { readonly userId: string; readonly name: string },
  ): Promise<ConversationSummaryRecord> {
    const latest = await this.summaries.latest(tenantId, conversationId);
    if (latest && this.clock().getTime() - latest.at.getTime() < SUMMARY_COOLDOWN_MS) {
      return latest;
    }
    return this.summarize.execute({ tenantId, conversationId, trigger: 'MANUAL', actor });
  }
}
