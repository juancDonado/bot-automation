import { Injectable } from '@nestjs/common';
import type {
  AIToolCall,
  AIToolDefinition,
  AIToolExecutionContext,
  AIToolExecutionResult,
  AIToolHandlerPort,
} from '../../../domain';
import { ESCALATE_TO_HUMAN_TOOL, HandOffToHumanUseCase } from '../../../application';

/**
 * Second business tool: hands the conversation off to a human agent through
 * HandOffToHumanUseCase (WAITING_HUMAN + notice to the business). The AI
 * decides when this is warranted (customer explicitly asks for a person,
 * request is out of scope, etc.); a state that forbids the hand-off becomes
 * a failed result, never an exception.
 */
@Injectable()
export class EscalateToHumanTool implements AIToolHandlerPort {
  readonly definition: AIToolDefinition = {
    name: ESCALATE_TO_HUMAN_TOOL,
    description:
      'Hands the conversation off to a human agent; the bot stops answering this customer afterwards. ' +
      'Use it ONLY when the customer explicitly asks to talk to a person, or has a problem (complaint, ' +
      'error, special case) you tried and cannot solve. Do NOT use it for questions you simply have no ' +
      'information about: say you do not have that information instead.',
    parametersSchema: {
      type: 'object',
      properties: {
        reason: {
          type: 'string',
          description: 'Brief reason for escalating, shown to the human agent picking up the conversation.',
        },
      },
      required: ['reason'],
      additionalProperties: false,
    },
  };

  constructor(private readonly handOffToHuman: HandOffToHumanUseCase) {}

  async execute(call: AIToolCall, context: AIToolExecutionContext): Promise<AIToolExecutionResult> {
    const reason = call.arguments.reason;
    if (typeof reason !== 'string' || !reason.trim()) {
      return this.failed(call, 'Missing or invalid "reason" argument.');
    }

    const result = await this.handOffToHuman.execute(context.conversationId, reason.trim());
    switch (result.outcome) {
      case 'HANDED_OFF':
      case 'ALREADY_WITH_HUMAN':
        return {
          toolCallId: call.id,
          toolName: this.definition.name,
          succeeded: true,
          output: { escalated: true, reason: reason.trim() },
        };
      case 'NOT_FOUND':
        return this.failed(call, `Conversation "${context.conversationId}" not found.`);
      case 'NOT_ALLOWED':
        return this.failed(call, `Conversation is ${result.status} and cannot be handed to a human agent.`);
    }
  }

  private failed(call: AIToolCall, errorMessage: string): AIToolExecutionResult {
    return { toolCallId: call.id, toolName: this.definition.name, succeeded: false, output: {}, errorMessage };
  }
}
