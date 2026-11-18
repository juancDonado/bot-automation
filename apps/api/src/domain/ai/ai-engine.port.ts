import type { NormalizedMessage } from '../messaging/normalized-message.interface';
import type { AIDecisionResult } from './ai-decision.type';
import type { AIToolDefinition } from './ai-tool.interface';
import type { ConversationTurn } from './conversation-turn.interface';

export interface AIDecisionInput {
  readonly tenantId: string;
  readonly conversationId: string;
  readonly systemPrompt: string;
  readonly history: readonly ConversationTurn[];
  readonly availableTools: readonly AIToolDefinition[];
  readonly incomingMessage: NormalizedMessage;
}

/**
 * Port implemented by infrastructure/ai adapters (OpenAI, Anthropic, local
 * models, ...). The domain and application layers only ever depend on this
 * contract, never on a concrete LLM SDK.
 */
export interface AIEnginePort {
  decide(input: AIDecisionInput): Promise<AIDecisionResult>;
}
