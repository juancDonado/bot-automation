import { randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import OpenAI from 'openai';
import type { AIDecisionInput, AIDecisionResult, AIEnginePort, AiEngineConnection } from '../../../domain';
import { AI_PROVIDER_BASE_URL } from '../../../domain';
import { toOpenAIMessages, toOpenAITools } from './openai-message.mapper';
import { toAIEngineError } from './openai-error.util';
import { parseTextToolCall } from './text-tool-call.util';

/**
 * The SDK follows redirects: a public server could answer 307 to an internal address after
 * the base URL check passed. With `redirect: 'manual'` a 3xx is just a failed request (a
 * non-retryable engine error). `fetchWithTimeout` is the SDK's single exit for requests.
 */
export class NoRedirectOpenAI extends OpenAI {
  override fetchWithTimeout(
    ...[url, init, ms, controller]: Parameters<OpenAI['fetchWithTimeout']>
  ): ReturnType<OpenAI['fetchWithTimeout']> {
    return super.fetchWithTimeout(url, { ...init, redirect: 'manual' }, ms, controller);
  }
}

/** The OpenAI SDK requires a key; self-hosted servers (Ollama) ignore it. */
const PLACEHOLDER_API_KEY = 'not-needed';

/**
 * Any server that speaks OpenAI's /chat/completions (tool_calls included): OpenAI itself,
 * Gemini, Groq, OpenRouter, Ollama, or the platform engine from the environment.
 */
export class OpenAiCompatibleEngine implements AIEnginePort {
  private readonly logger = new Logger(OpenAiCompatibleEngine.name);
  private readonly client: OpenAI;
  private readonly model: string;

  constructor(
    connection: AiEngineConnection,
    /** Runs before every request (the SSRF guard for tenant-supplied URLs). */
    private readonly beforeRequest: () => Promise<void> = () => Promise.resolve(),
  ) {
    this.client = new NoRedirectOpenAI({
      apiKey: connection.apiKey ?? PLACEHOLDER_API_KEY,
      baseURL: connection.baseUrl ?? AI_PROVIDER_BASE_URL[connection.provider],
    });
    this.model = connection.model;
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
      await this.beforeRequest();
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
