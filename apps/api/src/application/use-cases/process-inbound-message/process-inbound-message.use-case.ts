import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import {
  type AIDecisionResult,
  type AIToolDefinition,
  type AIToolExecutionContext,
  type ConversationRepositoryPort,
  Conversation,
  ConversationStatus,
  type ConversationTurn,
  type HandoffNotifierPort,
  MessageDeliveryStatus,
  type MessageRepositoryPort,
  type NormalizedMessage,
  type TenantChannelContext,
} from '../../../domain';
import { toConversationTurn } from '../../mappers/message-to-conversation-turn.mapper';
import { toolResultsToTurns } from '../../mappers/tool-result-to-conversation-turn.mapper';
import { AiEngineResolver } from '../../services/ai-engine-resolver.service';
import { AiToolHandlerRegistryService } from '../../services/ai-tool-handler-registry.service';
import { ReplySenderService } from '../../services/reply-sender.service';
import {
  CONVERSATION_REPOSITORY_PORT,
  HANDOFF_NOTIFIER_PORT,
  MESSAGE_REPOSITORY_PORT,
} from '../../ports/injection-tokens';
import { ExecuteAIToolCallUseCase } from '../execute-ai-tool-call/execute-ai-tool-call.use-case';
import { HandOffToHumanUseCase } from '../hand-off-to-human/hand-off-to-human.use-case';
import { ResolveTenantContextUseCase } from '../resolve-tenant-context/resolve-tenant-context.use-case';
import type { ProcessInboundMessageInput } from './process-inbound-message.input';
import type { ProcessInboundMessageResult } from './process-inbound-message.result';

const HISTORY_LIMIT = 20;
const MAX_TOOL_ITERATIONS = 3;

/**
 * Slow-path orchestrator, run off the BullMQ worker (see InboundMessageQueuePort).
 * Owns the full agentic loop: resolve tenant -> resolve conversation -> persist
 * inbound message -> ask the AI engine -> execute any tool calls it requests,
 * feeding results back, bounded by MAX_TOOL_ITERATIONS -> send the final reply.
 * Conversations owned by a human agent (WAITING_HUMAN) only get the inbound
 * message persisted and the business notified; exceeding the tool loop hands
 * the conversation to a human.
 * Replies go through an outbox (PENDING -> SENT) so BullMQ retries are safe:
 * a retried job resends a pending reply instead of re-running the AI and tools.
 */
@Injectable()
export class ProcessInboundMessageUseCase {
  constructor(
    private readonly resolveTenantContext: ResolveTenantContextUseCase,
    private readonly executeAIToolCall: ExecuteAIToolCallUseCase,
    private readonly handOffToHuman: HandOffToHumanUseCase,
    private readonly replySender: ReplySenderService,
    private readonly toolHandlerRegistry: AiToolHandlerRegistryService,
    @Inject(CONVERSATION_REPOSITORY_PORT)
    private readonly conversationRepository: ConversationRepositoryPort,
    @Inject(MESSAGE_REPOSITORY_PORT)
    private readonly messageRepository: MessageRepositoryPort,
    private readonly aiEngineResolver: AiEngineResolver,
    @Inject(HANDOFF_NOTIFIER_PORT) private readonly handoffNotifier: HandoffNotifierPort,
  ) {}

  async execute(input: ProcessInboundMessageInput): Promise<ProcessInboundMessageResult> {
    const { message } = input;

    const tenantContext = await this.resolveTenantContext.execute(message.tenantId, message.channel);
    const conversation = await this.resolveConversation(message);
    await this.messageRepository.save(message);

    if (conversation.isAwaitingHuman) {
      await this.handoffNotifier.notify({
        type: 'conversation.message_received',
        tenantId: conversation.tenantId,
        conversationId: conversation.id,
        channel: conversation.channel,
        contact: conversation.contact,
        externalMessageId: message.externalMessageId,
        content: message.content,
      });
      return {
        conversationId: conversation.id,
        outcome: 'AWAITING_HUMAN',
        reason: 'A human agent owns this conversation; the bot stays silent.',
      };
    }

    // Retry of a job that already produced a reply: never ask the AI (or run tools) again.
    const previousReply = await this.messageRepository.findReplyTo(tenantContext.tenantId, message.externalMessageId);
    if (previousReply) {
      if (previousReply.deliveryStatus === MessageDeliveryStatus.PENDING) {
        await this.replySender.deliver(tenantContext, conversation, previousReply);
        return { conversationId: conversation.id, outcome: 'REPLIED', reason: 'Resent the reply of a failed attempt.' };
      }
      return { conversationId: conversation.id, outcome: 'REPLIED', reason: 'Reply was already sent.' };
    }

    const tools = (await this.toolHandlerRegistry.toolsFor(tenantContext.tenantId)).definitions();
    const toolContext: AIToolExecutionContext = {
      tenantId: tenantContext.tenantId,
      conversationId: conversation.id,
      channel: conversation.channel,
      contact: conversation.contact,
      inboundExternalMessageId: message.externalMessageId,
    };

    let history = await this.buildHistory(conversation.id);
    let decision = await this.requestDecision(tenantContext, conversation.id, history, message, tools);
    let iterations = 0;

    while (decision.type === 'TOOL_CALL' && iterations < MAX_TOOL_ITERATIONS) {
      const toolResults = await Promise.all(
        decision.toolCalls.map((call) => this.executeAIToolCall.execute(call, toolContext)),
      );
      history = [...history, ...toolResultsToTurns(toolResults)];
      decision = await this.requestDecision(tenantContext, conversation.id, history, message, tools);
      iterations += 1;
    }

    if (decision.type === 'TOOL_CALL') {
      const loopExceeded = `Tool-call loop exceeded ${MAX_TOOL_ITERATIONS} iterations`;
      const handOff = await this.handOffToHuman.execute(conversation.id, `${loopExceeded}.`);
      return {
        conversationId: conversation.id,
        outcome: 'ESCALATED',
        reason:
          handOff.outcome === 'NOT_ALLOWED'
            ? `${loopExceeded}; conversation is ${handOff.status} and cannot be handed to a human agent.`
            : `${loopExceeded}; conversation handed to a human agent.`,
      };
    }

    if (decision.type === 'MESSAGE') {
      // A person may have taken the conversation from the portal while the AI was thinking:
      // the customer must not get the bot's answer on top of theirs.
      const latest = await this.conversationRepository.findById(conversation.id);
      if (latest?.isAwaitingHuman) {
        return {
          conversationId: conversation.id,
          outcome: 'AWAITING_HUMAN',
          reason: 'Taken by a human while the bot was answering.',
        };
      }
      await this.replySender.send(tenantContext, conversation, decision.content, message.externalMessageId);
      return { conversationId: conversation.id, outcome: 'REPLIED' };
    }

    return {
      conversationId: conversation.id,
      outcome: 'NO_ACTION',
      reason: decision.reason,
    };
  }

  private async resolveConversation(message: NormalizedMessage): Promise<Conversation> {
    const existing = await this.conversationRepository.findByExternalId(
      message.tenantId,
      message.channel,
      message.externalConversationId,
    );

    const conversation = existing
      ? existing.withLastMessageAt(message.timestamp)
      : Conversation.create({
          id: randomUUID(),
          tenantId: message.tenantId,
          channel: message.channel,
          externalConversationId: message.externalConversationId,
          contact: message.sender,
          status: ConversationStatus.OPEN,
          lastMessageAt: message.timestamp,
        });

    await this.conversationRepository.save(conversation);
    return conversation;
  }

  private async buildHistory(conversationId: string): Promise<readonly ConversationTurn[]> {
    const pastMessages = await this.messageRepository.listByConversation(conversationId, HISTORY_LIMIT);
    return pastMessages.map(toConversationTurn);
  }

  private async requestDecision(
    tenantContext: TenantChannelContext,
    conversationId: string,
    history: readonly ConversationTurn[],
    incomingMessage: NormalizedMessage,
    availableTools: readonly AIToolDefinition[],
  ): Promise<AIDecisionResult> {
    const aiEngine = await this.aiEngineResolver.resolve(tenantContext.tenantId);
    return aiEngine.decide({
      tenantId: tenantContext.tenantId,
      conversationId,
      systemPrompt: tenantContext.aiSystemPrompt,
      history,
      availableTools,
      incomingMessage,
    });
  }
}
