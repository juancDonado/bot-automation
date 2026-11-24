import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  ConversationStatus,
  type ConversationHandoffRepositoryPort,
  type ConversationRepositoryPort,
  type HandoffNotifierPort,
  type SummaryQueuePort,
} from '../../../domain';
import {
  CONVERSATION_HANDOFF_REPOSITORY_PORT,
  CONVERSATION_REPOSITORY_PORT,
  HANDOFF_NOTIFIER_PORT,
  SUMMARY_QUEUE_PORT,
} from '../../ports/injection-tokens';

export type HandOffToHumanResult =
  | { readonly outcome: 'HANDED_OFF' }
  | { readonly outcome: 'ALREADY_WITH_HUMAN' }
  | { readonly outcome: 'NOT_FOUND' }
  | { readonly outcome: 'NOT_ALLOWED'; readonly status: ConversationStatus };

/**
 * The single way a conversation reaches WAITING_HUMAN (escalate_to_human
 * tool, tool-loop overflow): moves it and notifies the business once.
 * Never throws for a state that forbids it: an exception inside the inbound
 * worker would make BullMQ retry the whole AI loop and its tools.
 */
@Injectable()
export class HandOffToHumanUseCase {
  constructor(
    @Inject(CONVERSATION_REPOSITORY_PORT) private readonly conversationRepository: ConversationRepositoryPort,
    @Inject(HANDOFF_NOTIFIER_PORT) private readonly handoffNotifier: HandoffNotifierPort,
    @Inject(CONVERSATION_HANDOFF_REPOSITORY_PORT) private readonly handoffs: ConversationHandoffRepositoryPort,
    @Inject(SUMMARY_QUEUE_PORT) private readonly summaryQueue: SummaryQueuePort,
  ) {}

  private readonly logger = new Logger(HandOffToHumanUseCase.name);

  async execute(conversationId: string, reason: string): Promise<HandOffToHumanResult> {
    // Fresh read: a tool may have handed it off earlier in the same job.
    const conversation = await this.conversationRepository.findById(conversationId);
    if (!conversation) {
      return { outcome: 'NOT_FOUND' };
    }
    if (conversation.isAwaitingHuman) {
      return { outcome: 'ALREADY_WITH_HUMAN' };
    }
    if (!conversation.canTransitionTo(ConversationStatus.WAITING_HUMAN)) {
      return { outcome: 'NOT_ALLOWED', status: conversation.status };
    }

    // Unassigned (it waits for whoever takes it) and only if nobody changed it meanwhile.
    const handedOff = conversation.unassign().transitionTo(ConversationStatus.WAITING_HUMAN);
    if (!(await this.conversationRepository.transitionIf(handedOff, conversation.status))) {
      return { outcome: 'ALREADY_WITH_HUMAN' };
    }
    await this.handoffs.record({ tenantId: conversation.tenantId, conversationId: conversation.id, reason });
    await this.handoffNotifier.notify({
      type: 'conversation.escalated',
      tenantId: conversation.tenantId,
      conversationId: conversation.id,
      channel: conversation.channel,
      contact: conversation.contact,
      reason,
    });
    // Best effort: the hand-off never waits for (nor fails because of) the summary.
    // Not awaited: with Redis down, add() waits for the reconnection instead of failing.
    void this.summaryQueue
      .enqueue({ tenantId: conversation.tenantId, conversationId: conversation.id })
      .catch((error: unknown) =>
        this.logger.warn(
          `Could not queue the summary of conversation ${conversation.id}: ${error instanceof Error ? error.message : String(error)}`,
        ),
      );
    return { outcome: 'HANDED_OFF' };
  }
}
