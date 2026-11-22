import { Inject, Injectable } from '@nestjs/common';
import type { ConversationCounts, PortalConversationQueryPort } from '../../../domain';
import { PORTAL_CONVERSATION_QUERY_PORT } from '../../ports/injection-tokens';

/** Numbers of the inbox views (all, unassigned, mine, leads) for whoever looks. */
@Injectable()
export class CountPortalConversationsUseCase {
  constructor(@Inject(PORTAL_CONVERSATION_QUERY_PORT) private readonly query: PortalConversationQueryPort) {}

  execute(tenantId: string, viewerUserId: string): Promise<ConversationCounts> {
    return this.query.counts(tenantId, viewerUserId);
  }
}
