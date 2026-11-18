import type { AIToolCall } from './ai-tool.interface';

export interface AIToolCallDecision {
  readonly type: 'TOOL_CALL';
  readonly toolCalls: readonly AIToolCall[];
}

export interface AIMessageDecision {
  readonly type: 'MESSAGE';
  readonly content: string;
}

export interface AINoActionDecision {
  readonly type: 'NO_ACTION';
  readonly reason: string;
}

/**
 * Every decision the AI core can hand back to the application layer.
 * Exhaustive discriminated union: adding a new variant forces every
 * `switch` consumer to be updated (compile-time closed/open enforcement).
 */
export type AIDecisionResult = AIToolCallDecision | AIMessageDecision | AINoActionDecision;
