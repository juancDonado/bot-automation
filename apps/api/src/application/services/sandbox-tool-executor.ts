import type { AIToolCall, AIToolExecutionContext, AIToolExecutionResult } from '../../domain';
import type { TenantToolset } from './ai-tool-handler-registry.service';

/** What the bot did during a playground turn, for the portal to show. */
export interface SandboxAction {
  readonly tool: string;
  readonly arguments: Readonly<Record<string, unknown>>;
  /** True when the tool has side effects and was only pretended. */
  readonly simulated: boolean;
  readonly succeeded: boolean;
}

/** What a simulated tool tells the AI, so the conversation goes on as it would for real. */
export const SIMULATED_OUTPUT = { ok: true, simulated: true } as const;

/**
 * Runs the tools of a "Probá tu bot" turn: only those that declare `sideEffects: false` (read-only)
 * really run; everything else (hand-off, tenant workflows, any new tool by default) is simulated.
 * Nothing is written to the tool execution log, so tests never count as leads.
 */
export class SandboxToolExecutor {
  private readonly done: SandboxAction[] = [];

  constructor(
    private readonly toolset: TenantToolset,
    private readonly context: AIToolExecutionContext,
  ) {}

  async execute(call: AIToolCall): Promise<AIToolExecutionResult> {
    const handler = this.toolset.resolve(call.name);
    if (!handler) {
      return this.record(call, false, {
        toolCallId: call.id,
        toolName: call.name,
        succeeded: false,
        output: {},
        errorMessage: `No handler registered for tool "${call.name}".`,
      });
    }
    if (handler.sideEffects !== false) {
      return this.record(call, true, {
        toolCallId: call.id,
        toolName: call.name,
        succeeded: true,
        output: SIMULATED_OUTPUT,
      });
    }
    try {
      return this.record(call, false, await handler.execute(call, this.context));
    } catch (error) {
      return this.record(call, false, {
        toolCallId: call.id,
        toolName: call.name,
        succeeded: false,
        output: {},
        errorMessage: error instanceof Error ? error.message : String(error),
      });
    }
  }

  actions(): readonly SandboxAction[] {
    return this.done;
  }

  private record(call: AIToolCall, simulated: boolean, result: AIToolExecutionResult): AIToolExecutionResult {
    this.done.push({ tool: call.name, arguments: call.arguments, simulated, succeeded: result.succeeded });
    return result;
  }
}
