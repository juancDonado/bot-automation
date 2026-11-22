import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Inject } from '@nestjs/common';
import { type Job, UnrecoverableError } from 'bullmq';
import {
  ConversationNotFoundError,
  CONVERSATION_REPOSITORY_PORT,
  HANDOFF_NOTIFIER_PORT,
  NothingToSummarizeError,
  SummarizeConversationUseCase,
  SummaryFailedError,
} from '../../application';
import type { ConversationRepositoryPort, HandoffNotifierPort, SummaryJob } from '../../domain';
import { SUMMARIES_QUEUE } from './queue-names.constant';

/** Summarizes a handed-off conversation in the background and tells the business it is ready. */
@Processor(SUMMARIES_QUEUE)
export class SummaryProcessor extends WorkerHost {
  constructor(
    private readonly summarize: SummarizeConversationUseCase,
    @Inject(HANDOFF_NOTIFIER_PORT) private readonly notifier: HandoffNotifierPort,
    @Inject(CONVERSATION_REPOSITORY_PORT) private readonly conversations: ConversationRepositoryPort,
  ) {
    super();
  }

  async process(job: Job<SummaryJob>): Promise<void> {
    const { tenantId, conversationId } = job.data;
    let summary: string;
    try {
      summary = (await this.summarize.execute({ tenantId, conversationId, trigger: 'HANDOFF' })).text;
    } catch (error) {
      // Nothing to do, and retrying will not change it.
      if (error instanceof NothingToSummarizeError || error instanceof ConversationNotFoundError) return;
      if (error instanceof SummaryFailedError && !error.retryable) throw new UnrecoverableError(error.message);
      throw error;
    }
    const conversation = await this.conversations.findById(conversationId);
    if (!conversation || conversation.tenantId !== tenantId) return;
    await this.notifier.notify({
      type: 'conversation.summarized',
      tenantId,
      conversationId,
      channel: conversation.channel,
      contact: conversation.contact,
      summary,
    });
  }
}
