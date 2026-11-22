import { Inject, Injectable } from '@nestjs/common';
import {
  type Conversation,
  ConversationStatus,
  type ConversationRepositoryPort,
  type MessageRepositoryPort,
  type NormalizedMessage,
} from '../../../domain';
import { ConversationNotFoundError, ConversationNotWithHumanError } from '../../errors/application.error';
import { CONVERSATION_REPOSITORY_PORT, MESSAGE_REPOSITORY_PORT } from '../../ports/injection-tokens';
import { ReplySenderService } from '../../services/reply-sender.service';
import { ResolveTenantContextUseCase } from '../resolve-tenant-context/resolve-tenant-context.use-case';

const WAITING_LIST_LIMIT = 50;
const HISTORY_LIMIT = 50;

/**
 * What a human agent does with a handed-off conversation: see which ones
 * wait, read them, answer the customer and give the conversation back to the
 * bot. Every operation is scoped to the tenant in the request.
 */
@Injectable()
export class HumanAgentUseCase {
  constructor(
    private readonly resolveTenantContext: ResolveTenantContextUseCase,
    private readonly replySender: ReplySenderService,
    @Inject(CONVERSATION_REPOSITORY_PORT) private readonly conversationRepository: ConversationRepositoryPort,
    @Inject(MESSAGE_REPOSITORY_PORT) private readonly messageRepository: MessageRepositoryPort,
  ) {}

  async listWaiting(tenantId: string): Promise<readonly Conversation[]> {
    return this.conversationRepository.listByStatus(tenantId, ConversationStatus.WAITING_HUMAN, WAITING_LIST_LIMIT);
  }

  async history(tenantId: string, conversationId: string): Promise<readonly NormalizedMessage[]> {
    const conversation = await this.findOwned(tenantId, conversationId);
    return this.messageRepository.listByConversation(conversation.id, HISTORY_LIMIT);
  }

  /** Sends the agent's text to the customer; only while the agent owns the conversation. */
  async reply(tenantId: string, conversationId: string, text: string): Promise<NormalizedMessage> {
    const conversation = await this.findWithHuman(tenantId, conversationId);
    const tenantContext = await this.resolveTenantContext.execute(tenantId, conversation.channel);
    return this.replySender.send(tenantContext, conversation, text);
  }

  /** WAITING_HUMAN -> OPEN: the bot answers the customer's next message again. */
  async release(tenantId: string, conversationId: string): Promise<Conversation> {
    const conversation = await this.findWithHuman(tenantId, conversationId);
    const released = conversation.unassign().transitionTo(ConversationStatus.OPEN);
    await this.conversationRepository.transitionIf(released, ConversationStatus.WAITING_HUMAN);
    return released;
  }

  private async findOwned(tenantId: string, conversationId: string): Promise<Conversation> {
    const conversation = await this.conversationRepository.findById(conversationId);
    if (!conversation || conversation.tenantId !== tenantId) {
      throw new ConversationNotFoundError(tenantId, conversationId);
    }
    return conversation;
  }

  private async findWithHuman(tenantId: string, conversationId: string): Promise<Conversation> {
    const conversation = await this.findOwned(tenantId, conversationId);
    if (!conversation.isAwaitingHuman) {
      throw new ConversationNotWithHumanError(conversation.id, conversation.status);
    }
    return conversation;
  }
}
