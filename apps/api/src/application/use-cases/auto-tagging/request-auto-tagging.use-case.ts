import { Inject, Injectable, Optional } from '@nestjs/common';
import {
  AUTO_TAG_BACKFILL_DAYS,
  AUTO_TAG_BACKFILL_LIMIT,
  type Clock,
  type ConversationTagRepositoryPort,
  DomainError,
  systemClock,
  type TaggingQueuePort,
} from '../../../domain';
import { CLOCK, CONVERSATION_TAG_REPOSITORY_PORT, TAGGING_QUEUE_PORT } from '../../ports/injection-tokens';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Queues the company's recent conversations (activity in the last AUTO_TAG_BACKFILL_DAYS, newest
 * first, up to AUTO_TAG_BACKFILL_LIMIT) to be tagged by the bot. DomainError `AUTO_TAG_NOT_READY`
 * when no tag has a description, so the bot would have nothing to apply.
 */
@Injectable()
export class RequestAutoTaggingUseCase {
  constructor(
    @Inject(CONVERSATION_TAG_REPOSITORY_PORT) private readonly tags: ConversationTagRepositoryPort,
    @Inject(TAGGING_QUEUE_PORT) private readonly queue: TaggingQueuePort,
    @Optional() @Inject(CLOCK) private readonly clock: Clock = systemClock,
  ) {}

  async execute(tenantId: string): Promise<{ queued: number }> {
    if ((await this.tags.listForAutoTagging(tenantId)).length === 0) {
      throw new DomainError('AUTO_TAG_NOT_READY', 'No tag has a description for the bot.');
    }
    const since = new Date(this.clock().getTime() - AUTO_TAG_BACKFILL_DAYS * DAY_MS);
    const ids = await this.tags.recentConversationIds(tenantId, since, AUTO_TAG_BACKFILL_LIMIT);
    for (const conversationId of ids) await this.queue.now({ tenantId, conversationId, force: true });
    return { queued: ids.length };
  }
}
