import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import {
  type AIToolExecutionContext,
  type Clock,
  type ConversationRepositoryPort,
  Conversation,
  ConversationStatus,
  type ConversationTurn,
  type HandoffNotifierPort,
  MessageDeliveryStatus,
  type MessageRepositoryPort,
  type NormalizedMessage,
  type TaggingQueuePort,
  isOpenAt,
  outOfHoursText,
  systemClock,
  type TenantChannelContext,
} from '../../../domain';
import { toConversationTurn } from '../../mappers/message-to-conversation-turn.mapper';
import { AiEngineResolver } from '../../services/ai-engine-resolver.service';
import { AiToolHandlerRegistryService } from '../../services/ai-tool-handler-registry.service';
import { ReplySenderService } from '../../services/reply-sender.service';
import { BotTurnService, MAX_TOOL_ITERATIONS } from '../../services/bot-turn.service';
import {
  CLOCK,
  CONVERSATION_REPOSITORY_PORT,
  HANDOFF_NOTIFIER_PORT,
  MESSAGE_REPOSITORY_PORT,
  TAGGING_QUEUE_PORT,
} from '../../ports/injection-tokens';
import { ExecuteAIToolCallUseCase } from '../execute-ai-tool-call/execute-ai-tool-call.use-case';
import { ESCALATE_TO_HUMAN_TOOL, HandOffToHumanUseCase } from '../hand-off-to-human/hand-off-to-human.use-case';
import { ResolveTenantContextUseCase } from '../resolve-tenant-context/resolve-tenant-context.use-case';
import type { ProcessInboundMessageInput } from './process-inbound-message.input';
import type { ProcessInboundMessageResult } from './process-inbound-message.result';

const HISTORY_LIMIT = 20;

/** Hand-off reason when the bot keeps calling tools without answering: the agent and the business webhook read it. */
export const LOOP_EXCEEDED_HANDOFF_REASON = 'El bot no logró resolverlo: superó el límite de pasos con herramientas.';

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
    @Inject(TAGGING_QUEUE_PORT) private readonly taggingQueue: TaggingQueuePort,
    @Optional() @Inject(CLOCK) private readonly clock: Clock = systemClock,
  ) {}

  private readonly logger = new Logger(ProcessInboundMessageUseCase.name);

  // Built here (not injected) so the decision loop is shared without changing this use case's wiring.
  private get botTurn(): BotTurnService {
    return new BotTurnService(this.aiEngineResolver);
  }

  /** Auto-tagging is only a helper: failing to schedule it never stops the bot from answering. */
  private scheduleAutoTagging(tenantId: string, conversationId: string): void {
    void this.taggingQueue.afterSilence({ tenantId, conversationId }).catch((error: unknown) => {
      this.logger.warn(`Could not schedule auto-tagging of conversation ${conversationId}: ${String(error)}`);
    });
  }

  async execute(input: ProcessInboundMessageInput): Promise<ProcessInboundMessageResult> {
    const { message } = input;

    const tenantContext = await this.resolveTenantContext.execute(message.tenantId, message.channel);
    const conversation = await this.resolveConversation(message);
    await this.messageRepository.save(message);
    this.scheduleAutoTagging(conversation.tenantId, conversation.id);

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

    // Set when the bot hands the conversation off in this turn: its goodbye must still go out,
    // even if the hand-off assigned the conversation to someone right away.
    let handedOff = false;
    const { decision, loopExceeded } = await this.botTurn.run({
      tenantId: tenantContext.tenantId,
      conversationId: conversation.id,
      systemPrompt: tenantContext.aiSystemPrompt,
      history: await this.buildHistory(conversation.id),
      incomingMessage: message,
      tools,
      executeTool: async (call) => {
        const result = await this.executeAIToolCall.execute(call, toolContext);
        if (result.toolName === ESCALATE_TO_HUMAN_TOOL && result.succeeded) handedOff = true;
        return result;
      },
    });

    if (loopExceeded || decision.type === 'TOOL_CALL') {
      const exceeded = `Tool-call loop exceeded ${MAX_TOOL_ITERATIONS} iterations`;
      const handOff = await this.handOffToHuman.execute(conversation.id, LOOP_EXCEEDED_HANDOFF_REASON);
      if (handOff.outcome === 'HANDED_OFF') await this.tellWhenTheTeamIsBack(tenantContext, conversation);
      return {
        conversationId: conversation.id,
        outcome: 'ESCALATED',
        reason:
          handOff.outcome === 'NOT_ALLOWED'
            ? `${exceeded}; conversation is ${handOff.status} and cannot be handed to a human agent.`
            : `${exceeded}; conversation handed to a human agent.`,
      };
    }

    // A blank reply is no reply: the channel would reject it and the job would retry it for nothing.
    if (decision.type === 'MESSAGE' && decision.content.trim()) {
      // A person may have taken the conversation from the portal while the AI was thinking:
      // the customer must not get the bot's answer on top of theirs. Unless the bot itself
      // handed it off in this turn: then this answer is its goodbye.
      const latest = await this.conversationRepository.findById(conversation.id);
      if (latest?.isAwaitingHuman && !handedOff) {
        return {
          conversationId: conversation.id,
          outcome: 'AWAITING_HUMAN',
          reason: 'Taken by a human while the bot was answering.',
        };
      }
      await this.replySender.send(tenantContext, conversation, decision.content, message.externalMessageId);
      if (handedOff) await this.tellWhenTheTeamIsBack(tenantContext, conversation);
      return { conversationId: conversation.id, outcome: 'REPLIED' };
    }

    return {
      conversationId: conversation.id,
      outcome: 'NO_ACTION',
      reason: decision.type === 'MESSAGE' ? 'The AI answered with blank text.' : decision.reason,
    };
  }

  /**
   * After a hand-off out of the hours of the team, tells the customer when someone will answer.
   * Best effort: the hand-off already happened, and a failure here must not make BullMQ retry the turn.
   */
  private async tellWhenTheTeamIsBack(tenantContext: TenantChannelContext, conversation: Conversation): Promise<void> {
    const hours = tenantContext.businessHours;
    const now = this.clock();
    if (!hours || isOpenAt(hours, now)) return;
    try {
      await this.replySender.send(
        tenantContext,
        conversation,
        outOfHoursText(hours, tenantContext.outOfHoursMessage ?? null, now),
      );
    } catch (error) {
      this.logger.warn(
        `Could not send the out-of-hours message of conversation ${conversation.id}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  private async resolveConversation(message: NormalizedMessage): Promise<Conversation> {
    const existing = await this.conversationRepository.findByExternalId(
      message.tenantId,
      message.channel,
      message.externalConversationId,
    );

    // The inbox sorts by this: when the message reached us, not the channel's own clock (Meta's
    // dashboard samples and late retries carry old timestamps and would sink to the bottom).
    const arrivedAt = new Date();
    const conversation = existing
      ? existing.withLastMessageAt(arrivedAt)
      : Conversation.create({
          id: randomUUID(),
          tenantId: message.tenantId,
          channel: message.channel,
          externalConversationId: message.externalConversationId,
          contact: message.sender,
          status: ConversationStatus.OPEN,
          lastMessageAt: arrivedAt,
        });

    await this.conversationRepository.save(conversation);
    return conversation;
  }

  private async buildHistory(conversationId: string): Promise<readonly ConversationTurn[]> {
    const pastMessages = await this.messageRepository.listByConversation(conversationId, HISTORY_LIMIT);
    return pastMessages.map(toConversationTurn);
  }
}
