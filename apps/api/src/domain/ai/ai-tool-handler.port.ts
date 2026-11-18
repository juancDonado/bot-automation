import type { ChannelType } from '../messaging/message-channel.enum';
import type { MessageParticipant } from '../messaging/message-participant.interface';
import type { AIToolCall, AIToolDefinition } from './ai-tool.interface';
import type { AIToolExecutionResult } from './ai-tool-execution-result.interface';

export interface AIToolExecutionContext {
  readonly tenantId: string;
  readonly conversationId: string;
  readonly channel: ChannelType;
  /** The customer the conversation is with (e.g. WhatsApp number + profile name). */
  readonly contact: MessageParticipant;
  /**
   * externalMessageId of the inbound message being answered. Stable across
   * job retries and webhook redeliveries, so tools can derive idempotency
   * keys from it.
   */
  readonly inboundExternalMessageId: string;
}

/**
 * Backend capability the AI core can invoke. Each handler is both the
 * declaration the LLM sees (`definition`, sent as an AIToolDefinition) and
 * the executable behind it. Adding a new tool means adding a new handler,
 * never branching inside the orchestration use case (Open/Closed).
 */
export interface AIToolHandlerPort {
  readonly definition: AIToolDefinition;
  /** Successful runs count as a lead in the portal metrics (tenant workflow tools set it). */
  readonly countsAsLead?: boolean;
  execute(call: AIToolCall, context: AIToolExecutionContext): Promise<AIToolExecutionResult>;
}
