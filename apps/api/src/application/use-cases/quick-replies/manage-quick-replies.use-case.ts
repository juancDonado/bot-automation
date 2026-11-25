import { Inject, Injectable } from '@nestjs/common';
import type { QuickReply, QuickReplyInput, QuickReplyRepositoryPort } from '../../../domain';
import {
  DomainError,
  MAX_QUICK_REPLIES_PER_TENANT,
  QUICK_REPLY_BODY_MAX,
  QUICK_REPLY_TITLE_MAX,
} from '../../../domain';
import { QuickReplyNotFoundError } from '../../errors/portal.errors';
import { QUICK_REPLY_REPOSITORY_PORT } from '../../ports/injection-tokens';

/** A company's quick replies: any member who can answer customers manages them from the inbox. */
@Injectable()
export class ManageQuickRepliesUseCase {
  constructor(@Inject(QUICK_REPLY_REPOSITORY_PORT) private readonly replies: QuickReplyRepositoryPort) {}

  list(tenantId: string): Promise<readonly QuickReply[]> {
    return this.replies.list(tenantId);
  }

  async create(tenantId: string, input: QuickReplyInput): Promise<QuickReply> {
    const clean = validated(input);
    if ((await this.replies.count(tenantId)) >= MAX_QUICK_REPLIES_PER_TENANT) {
      throw new DomainError(
        'QUICK_REPLY_LIMIT',
        `A company can have at most ${MAX_QUICK_REPLIES_PER_TENANT} quick replies.`,
        {
          max: MAX_QUICK_REPLIES_PER_TENANT,
        },
      );
    }
    return this.replies.create(tenantId, clean);
  }

  async update(tenantId: string, id: string, input: QuickReplyInput): Promise<QuickReply> {
    const updated = await this.replies.update(tenantId, id, validated(input));
    if (!updated) throw new QuickReplyNotFoundError(id);
    return updated;
  }

  async remove(tenantId: string, id: string): Promise<void> {
    if (!(await this.replies.remove(tenantId, id))) throw new QuickReplyNotFoundError(id);
  }
}

function validated(input: QuickReplyInput): QuickReplyInput {
  const title = input.title.trim();
  const body = input.body.trim();
  if (!title || title.length > QUICK_REPLY_TITLE_MAX) {
    throw new DomainError('INVALID_INPUT', `The title must have 1 to ${QUICK_REPLY_TITLE_MAX} characters.`);
  }
  if (!body || body.length > QUICK_REPLY_BODY_MAX) {
    throw new DomainError('INVALID_INPUT', `The text must have 1 to ${QUICK_REPLY_BODY_MAX} characters.`);
  }
  return { title, body };
}
