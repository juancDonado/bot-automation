import { Injectable } from '@nestjs/common';
import type {
  AIDecisionResult,
  AIToolCall,
  AIToolDefinition,
  AIToolExecutionResult,
  ConversationTurn,
  NormalizedMessage,
} from '../../domain';
import { toolResultsToTurns } from '../mappers/tool-result-to-conversation-turn.mapper';
import { AiEngineResolver } from './ai-engine-resolver.service';

/** Rounds of "run the tools the AI asked for, then ask again" before giving up. */
export const MAX_TOOL_ITERATIONS = 3;

export interface BotTurnInput {
  readonly tenantId: string;
  readonly conversationId: string;
  readonly systemPrompt: string;
  readonly history: readonly ConversationTurn[];
  readonly incomingMessage: NormalizedMessage;
  readonly tools: readonly AIToolDefinition[];
  /** Runs one tool call (the real executor logs it; the playground one simulates side effects). */
  readonly executeTool: (call: AIToolCall) => Promise<AIToolExecutionResult>;
  /** False for test turns: their failures are not the company's engine error. Default true. */
  readonly recordEngineErrors?: boolean;
}

export interface BotTurnResult {
  readonly decision: AIDecisionResult;
  readonly toolResults: AIToolExecutionResult[];
  /** The AI still wanted tools after MAX_TOOL_ITERATIONS rounds. */
  readonly loopExceeded: boolean;
}

/**
 * The bot's decision loop (AI -> tools -> AI, bounded), shared by real conversations and the
 * portal's "Probá tu bot" so both always decide the same way. Sending and side effects are the
 * caller's business.
 */
@Injectable()
export class BotTurnService {
  constructor(private readonly engines: AiEngineResolver) {}

  async run(input: BotTurnInput): Promise<BotTurnResult> {
    const engine = await this.engines.resolve(input.tenantId, { recordErrors: input.recordEngineErrors ?? true });
    const decide = (history: readonly ConversationTurn[]) =>
      engine.decide({
        tenantId: input.tenantId,
        conversationId: input.conversationId,
        systemPrompt: input.systemPrompt,
        history,
        availableTools: input.tools,
        incomingMessage: input.incomingMessage,
      });

    let history = input.history;
    let decision = await decide(history);
    const toolResults: AIToolExecutionResult[] = [];
    let iterations = 0;

    while (decision.type === 'TOOL_CALL' && iterations < MAX_TOOL_ITERATIONS) {
      const results = await Promise.all(decision.toolCalls.map((call) => input.executeTool(call)));
      toolResults.push(...results);
      history = [...history, ...toolResultsToTurns(results)];
      decision = await decide(history);
      iterations += 1;
    }

    return { decision, toolResults, loopExceeded: decision.type === 'TOOL_CALL' };
  }
}
