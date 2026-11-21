import Anthropic from '@anthropic-ai/sdk';
import type { AIDecisionInput, AIDecisionResult, AIEnginePort, AiEngineConnection } from '../../../domain';
import { toAIEngineErrorFromAnthropic } from './anthropic-error.util';
import { fromAnthropicMessage, toAnthropicMessages, toAnthropicTools } from './anthropic-message.mapper';

/**
 * Current Claude models think before answering and the thinking counts toward max_tokens:
 * a small cap leaves no room for the reply. Non-streaming requests stay well under the
 * SDK's HTTP timeout at this size.
 */
const MAX_TOKENS = 16_000;

/** A tenant's Claude, through the native Messages API. */
export class AnthropicEngine implements AIEnginePort {
  private readonly client: Anthropic;
  private readonly model: string;

  constructor(connection: AiEngineConnection) {
    // maxRetries 0: retries belong to the queue (BullMQ), which classifies the error first.
    this.client = new Anthropic({ apiKey: connection.apiKey ?? '', maxRetries: 0 });
    this.model = connection.model;
  }

  async decide(input: AIDecisionInput): Promise<AIDecisionResult> {
    const tools = toAnthropicTools(input.availableTools);
    const messages = toAnthropicMessages(input.history);
    if (messages.length === 0) return { type: 'NO_ACTION', reason: 'No customer message to answer.' };
    try {
      const message = await this.client.messages.create({
        model: this.model,
        max_tokens: MAX_TOKENS,
        system: input.systemPrompt,
        messages,
        ...(tools && { tools, tool_choice: { type: 'auto' as const } }),
      });
      return fromAnthropicMessage(message);
    } catch (error) {
      throw toAIEngineErrorFromAnthropic(error);
    }
  }
}
