import type { AIToolExecutionResult } from '../ai/ai-tool-execution-result.interface';

export interface AIToolExecutionLogEntry {
  readonly tenantId: string;
  readonly conversationId: string;
  readonly toolCall: {
    readonly name: string;
    readonly arguments: Readonly<Record<string, unknown>>;
  };
  readonly result: AIToolExecutionResult;
  /** Snapshot: the run succeeded and the tool counted as a lead at that moment. */
  readonly countedAsLead: boolean;
}

/** Audit trail port — every tool the AI actually invoked must stay traceable. */
export interface AIToolExecutionLogRepositoryPort {
  record(entry: AIToolExecutionLogEntry): Promise<void>;
}
