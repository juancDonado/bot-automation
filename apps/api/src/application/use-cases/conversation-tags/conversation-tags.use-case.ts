import { Inject, Injectable } from '@nestjs/common';
import {
  type AppliedTag,
  cleanTagInput,
  type ConversationRepositoryPort,
  type ConversationTag,
  type ConversationTagInput,
  type ConversationTagRepositoryPort,
  DomainError,
  MAX_TAGS_PER_TENANT,
} from '../../../domain';
import { ConversationNotFoundError } from '../../errors/application.error';
import { TagNotFoundError } from '../../errors/portal.errors';
import { CONVERSATION_REPOSITORY_PORT, CONVERSATION_TAG_REPOSITORY_PORT } from '../../ports/injection-tokens';

/** A company's tags: anyone who reads conversations sees them; the owner defines them. */
@Injectable()
export class ManageConversationTagsUseCase {
  constructor(@Inject(CONVERSATION_TAG_REPOSITORY_PORT) private readonly tags: ConversationTagRepositoryPort) {}

  list(tenantId: string): Promise<readonly ConversationTag[]> {
    return this.tags.list(tenantId);
  }

  async create(tenantId: string, input: ConversationTagInput): Promise<ConversationTag> {
    const data = cleanTagInput(input);
    if ((await this.tags.count(tenantId)) >= MAX_TAGS_PER_TENANT) {
      throw new DomainError('TAG_LIMIT', `A company can have at most ${MAX_TAGS_PER_TENANT} tags.`, {
        max: MAX_TAGS_PER_TENANT,
      });
    }
    return this.tags.create(tenantId, data);
  }

  async update(tenantId: string, tagId: string, input: ConversationTagInput): Promise<ConversationTag> {
    const updated = await this.tags.update(tenantId, tagId, cleanTagInput(input));
    if (!updated) throw new TagNotFoundError(tagId);
    return updated;
  }

  async remove(tenantId: string, tagId: string): Promise<void> {
    if (!(await this.tags.remove(tenantId, tagId))) throw new TagNotFoundError(tagId);
  }
}

/** Any member who answers customers marks which of the company's tags a conversation carries. */
@Injectable()
export class SetConversationTagsUseCase {
  constructor(
    @Inject(CONVERSATION_TAG_REPOSITORY_PORT) private readonly tags: ConversationTagRepositoryPort,
    @Inject(CONVERSATION_REPOSITORY_PORT) private readonly conversations: ConversationRepositoryPort,
  ) {}

  /** Replaces the tags of the conversation; answers them by name, saying which ones the bot put. */
  async execute(tenantId: string, conversationId: string, tagIds: readonly string[]): Promise<AppliedTag[]> {
    const conversation = await this.conversations.findById(conversationId);
    if (!conversation || conversation.tenantId !== tenantId) {
      throw new ConversationNotFoundError(tenantId, conversationId);
    }
    const wanted = [...new Set(tagIds)];
    const owned = await this.tags.list(tenantId);
    const unknown = wanted.find((id) => !owned.some((tag) => tag.id === id));
    if (unknown !== undefined) throw new TagNotFoundError(unknown);

    const byBot = await this.tags.setForConversation(conversationId, wanted);
    return owned.filter((tag) => wanted.includes(tag.id)).map((tag) => ({ ...tag, byBot: byBot.includes(tag.id) }));
  }
}
