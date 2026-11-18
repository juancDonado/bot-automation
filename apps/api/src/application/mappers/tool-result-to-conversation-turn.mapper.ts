import type { AIToolExecutionResult, ConversationTurn } from '../../domain';

/** Feeds executed tool outputs back into the AI history as TOOL turns. */
export function toolResultsToTurns(results: readonly AIToolExecutionResult[]): readonly ConversationTurn[] {
  return results.map((result) => ({
    role: 'TOOL',
    content: JSON.stringify({
      toolName: result.toolName,
      succeeded: result.succeeded,
      output: result.output,
      errorMessage: result.errorMessage,
    }),
    toolCallId: result.toolCallId,
  }));
}
