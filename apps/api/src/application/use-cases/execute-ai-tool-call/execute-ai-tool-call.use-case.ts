import { Inject, Injectable } from '@nestjs/common';
import type {
  AIToolCall,
  AIToolExecutionContext,
  AIToolExecutionLogRepositoryPort,
  AIToolExecutionResult,
  AIToolHandlerPort,
} from '../../../domain';
import { AiToolHandlerRegistryService } from '../../services/ai-tool-handler-registry.service';
import { AI_TOOL_EXECUTION_LOG_REPOSITORY_PORT } from '../../ports/injection-tokens';
import { EnterPipelineOnLeadUseCase } from '../pipeline/pipeline.use-case';

@Injectable()
export class ExecuteAIToolCallUseCase {
  constructor(
    private readonly toolHandlerRegistry: AiToolHandlerRegistryService,
    @Inject(AI_TOOL_EXECUTION_LOG_REPOSITORY_PORT)
    private readonly executionLog: AIToolExecutionLogRepositoryPort,
    private readonly enterPipeline: EnterPipelineOnLeadUseCase,
  ) {}

  async execute(call: AIToolCall, context: AIToolExecutionContext): Promise<AIToolExecutionResult> {
    const handler = (await this.toolHandlerRegistry.toolsFor(context.tenantId)).resolve(call.name);
    const result = handler ? await this.safelyExecute(handler, call, context) : this.unknownToolResult(call);

    const countedAsLead = result.succeeded && handler?.countsAsLead === true;
    await this.executionLog.record({
      tenantId: context.tenantId,
      conversationId: context.conversationId,
      toolCall: { name: call.name, arguments: call.arguments },
      result,
      countedAsLead,
    });
    // A lead opens a deal: the conversation enters the sales pipeline (never fails the turn).
    if (countedAsLead) await this.enterPipeline.execute(context.tenantId, context.conversationId);

    return result;
  }

  private async safelyExecute(
    handler: AIToolHandlerPort,
    call: AIToolCall,
    context: AIToolExecutionContext,
  ): Promise<AIToolExecutionResult> {
    try {
      return await handler.execute(call, context);
    } catch (error) {
      return {
        toolCallId: call.id,
        toolName: call.name,
        succeeded: false,
        output: {},
        errorMessage: error instanceof Error ? error.message : 'Unknown tool execution error.',
      };
    }
  }

  private unknownToolResult(call: AIToolCall): AIToolExecutionResult {
    return {
      toolCallId: call.id,
      toolName: call.name,
      succeeded: false,
      output: {},
      errorMessage: `No handler registered for tool "${call.name}".`,
    };
  }
}
