import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';
import type { AIDecisionInput, AIDecisionResult, AIEnginePort } from '../../../domain';
import { toOpenAIMessages, toOpenAITools } from './openai-message.mapper';
import { toAIEngineError } from './openai-error.util';
import { parseTextToolCall } from './text-tool-call.util';

@Injectable()
export class OpenAiAiEngineAdapter implements AIEnginePort {
  private readonly logger = new Logger(OpenAiAiEngineAdapter.name);
  private readonly client: OpenAI;
  private readonly model: string;

  constructor(config: ConfigService) {
    // Always instantiated (even under AI_ENGINE_PROVIDER=mock) since AiModule
    // wires both adapters and picks one at request time, so this must not
    // throw just because the key isn't configured yet.
    //
    // OPENAI_BASE_URL lets this same adapter target any OpenAI-compatible
    // endpoint — e.g. a local Ollama server (http://localhost:11434/v1) —
    // instead of api.openai.com, with no code change: Ollama implements the
    // same /chat/completions request/response shape, tool_calls included.
    this.client = new OpenAI({
      apiKey: config.get<string>('OPENAI_API_KEY', ''),
      baseURL: config.get<string>('OPENAI_BASE_URL') || undefined,
    });
    this.model = config.get<string>('OPENAI_MODEL', 'gpt-4o-mini');
  }

  async decide(input: AIDecisionInput): Promise<AIDecisionResult> {
    const completion = await this.requestCompletion(input);

    const choice = completion.choices[0]?.message;
    if (!choice) {
      return { type: 'NO_ACTION', reason: 'The AI engine returned no choices.' };
    }

    if (choice.tool_calls && choice.tool_calls.length > 0) {
      return {
        type: 'TOOL_CALL',
        toolCalls: choice.tool_calls.map((call) => ({
          id: call.id,
          name: call.function.name,
          arguments: this.parseArguments(call.function.arguments),
        })),
      };
    }

    if (choice.content) {
      return this.messageOrTextToolCall(choice.content, input);
    }

    return { type: 'NO_ACTION', reason: 'The AI engine returned neither content nor tool calls.' };
  }

  /** Provider failures surface as AIEngineError, classified as retryable or not. */
  private async requestCompletion(input: AIDecisionInput): Promise<OpenAI.Chat.Completions.ChatCompletion> {
    try {
      return await this.client.chat.completions.create({
        model: this.model,
        messages: toOpenAIMessages(input.systemPrompt, input.history),
        tools: toOpenAITools(input.availableTools),
        tool_choice: input.availableTools.length > 0 ? 'auto' : undefined,
      });
    } catch (error) {
      throw toAIEngineError(error);
    }
  }

  /**
   * A tool call written as text is never sent to the customer: run it when the
   * tool exists, otherwise stay silent (logged) rather than leak raw JSON.
   */
  private messageOrTextToolCall(content: string, input: AIDecisionInput): AIDecisionResult {
    const textCall = parseTextToolCall(content, new Set(input.availableTools.map((tool) => tool.name)));
    if (!textCall) {
      return { type: 'MESSAGE', content };
    }
    if (textCall.kind === 'unknown') {
      this.logger.warn(
        `Model wrote a call to unknown tool "${textCall.name}" as text (conversation ${input.conversationId}); not sent.`,
      );
      return { type: 'NO_ACTION', reason: `Model produced a text call to unknown tool "${textCall.name}".` };
    }
    this.logger.warn(`Model wrote a call to "${textCall.name}" as text; executing it as a tool call.`);
    return {
      type: 'TOOL_CALL',
      toolCalls: [{ id: `text_call_${randomUUID()}`, name: textCall.name, arguments: textCall.arguments }],
    };
  }

  private parseArguments(raw: string): Readonly<Record<string, unknown>> {
    try {
      return JSON.parse(raw) as Record<string, unknown>;
    } catch {
      this.logger.warn(`Failed to parse tool call arguments as JSON: ${raw}`);
      return {};
    }
  }
}
