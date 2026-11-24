import { Inject, Injectable } from '@nestjs/common';
import type { ConversationContactProfile, ConversationDetail, PortalConversationQueryPort } from '../../../domain';
import { ConversationNotFoundError } from '../../errors/application.error';
import { PORTAL_CONVERSATION_QUERY_PORT } from '../../ports/injection-tokens';

@Injectable()
export class GetPortalConversationUseCase {
  constructor(@Inject(PORTAL_CONVERSATION_QUERY_PORT) private readonly query: PortalConversationQueryPort) {}

  async execute(tenantId: string, conversationId: string): Promise<ConversationDetail> {
    const detail = await this.query.detail(tenantId, conversationId);
    if (!detail) {
      throw new ConversationNotFoundError(tenantId, conversationId);
    }
    return detail;
  }

  async contactProfile(tenantId: string, conversationId: string): Promise<ConversationContactProfile> {
    const profile = await this.query.contactProfile(tenantId, conversationId);
    if (!profile) {
      throw new ConversationNotFoundError(tenantId, conversationId);
    }
    return profile;
  }
}
