import { Inject, Injectable } from '@nestjs/common';
import type { ConversationListFilter, ConversationPage, PortalConversationQueryPort } from '../../../domain';
import { DEFAULT_CONVERSATION_PAGE_SIZE, DomainError, MAX_CONVERSATION_PAGE_SIZE } from '../../../domain';
import { PORTAL_CONVERSATION_QUERY_PORT } from '../../ports/injection-tokens';

@Injectable()
export class ListPortalConversationsUseCase {
  constructor(@Inject(PORTAL_CONVERSATION_QUERY_PORT) private readonly query: PortalConversationQueryPort) {}

  execute(tenantId: string, filter: Partial<ConversationListFilter>): Promise<ConversationPage> {
    const limit = filter.limit ?? DEFAULT_CONVERSATION_PAGE_SIZE;
    if (!Number.isInteger(limit) || limit < 1 || limit > MAX_CONVERSATION_PAGE_SIZE) {
      return Promise.reject(
        new DomainError('INVALID_INPUT', `limit must be between 1 and ${MAX_CONVERSATION_PAGE_SIZE}.`),
      );
    }
    return this.query.list(tenantId, { ...filter, limit });
  }
}
