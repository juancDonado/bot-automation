import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import {
  AssignmentEventType,
  type AutoAssignmentQueryPort,
  type Clock,
  type Conversation,
  type ConversationAssignmentEventRepositoryPort,
  ConversationStatus,
  type ConversationHandoffRepositoryPort,
  type ConversationRepositoryPort,
  type HandoffNotifierPort,
  pickAssignee,
  type SummaryQueuePort,
  systemClock,
} from '../../../domain';
import {
  AUTO_ASSIGNMENT_QUERY_PORT,
  CLOCK,
  CONVERSATION_ASSIGNMENT_EVENT_REPOSITORY_PORT,
  CONVERSATION_HANDOFF_REPOSITORY_PORT,
  CONVERSATION_REPOSITORY_PORT,
  HANDOFF_NOTIFIER_PORT,
  SUMMARY_QUEUE_PORT,
} from '../../ports/injection-tokens';

/** Name of the AI tool that hands a conversation off (implemented in infrastructure/ai/tools). */
export const ESCALATE_TO_HUMAN_TOOL = 'escalate_to_human';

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
    @Inject(AUTO_ASSIGNMENT_QUERY_PORT) private readonly autoAssignment: AutoAssignmentQueryPort,
    @Inject(CONVERSATION_ASSIGNMENT_EVENT_REPOSITORY_PORT)
    private readonly assignmentEvents: ConversationAssignmentEventRepositoryPort,
    @Optional() @Inject(CLOCK) private readonly clock: Clock = systemClock,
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
    await this.assignAutomatically(handedOff);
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

  /**
   * When the company turned it on, gives the conversation to the available person with the
   * lightest load. Best effort: without anyone (or on any failure) it waits for whoever takes it.
   */
  private async assignAutomatically(conversation: Conversation): Promise<void> {
    try {
      if (!(await this.autoAssignment.isEnabled(conversation.tenantId))) return;
      const assignee = pickAssignee(await this.autoAssignment.candidates(conversation.tenantId));
      if (!assignee) return;
      const at = this.clock();
      // Only if nobody took it between the hand-off and now.
      if (!(await this.conversationRepository.assignIfUnchanged(conversation.assignTo(assignee.userId, at), null))) {
        return;
      }
      await this.assignmentEvents.save({
        tenantId: conversation.tenantId,
        conversationId: conversation.id,
        type: AssignmentEventType.AUTO_ASSIGNED,
        actorUserId: assignee.userId,
        actorName: assignee.name,
        fromName: null,
        at,
      });
    } catch (error) {
      this.logger.warn(
        `Could not assign conversation ${conversation.id} automatically: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}
