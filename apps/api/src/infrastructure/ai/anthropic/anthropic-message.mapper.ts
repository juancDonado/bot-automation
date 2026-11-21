import type { Message, MessageParam, Tool } from '@anthropic-ai/sdk/resources/messages/messages';
import type { AIDecisionResult, AIToolDefinition, ConversationTurn } from '../../../domain';

/**
 * The history only records a tool's result (ConversationTurn has no record of the
 * assistant's tool_use), and the Messages API rejects a tool_result whose tool_use is not
 * right before it. So past tool results and system notes travel as plain user text.
 */
export function toAnthropicMessages(history: readonly ConversationTurn[]): MessageParam[] {
  const messages: MessageParam[] = history.map((turn) => {
    switch (turn.role) {
      case 'ASSISTANT':
        return { role: 'assistant', content: nonEmpty(turn.content) };
      case 'TOOL':
        return { role: 'user', content: `Resultado de la herramienta: ${turn.content}` };
      case 'SYSTEM':
        return { role: 'user', content: `Nota del sistema: ${turn.content}` };
      default:
        return { role: 'user', content: nonEmpty(turn.content) };
    }
  });
  // The conversation must start and end with the customer: a trailing bot turn is taken as a
  // prefill (rejected). It happens when a retried message is older than the last reply.
  const firstUser = messages.findIndex((message) => message.role === 'user');
  const lastUser = messages.map((message) => message.role).lastIndexOf('user');
  return firstUser === -1 ? [] : messages.slice(firstUser, lastUser + 1);
}

/** The Messages API rejects empty text (e.g. an image sent without caption). */
const EMPTY_TURN = '(mensaje sin texto)';

function nonEmpty(text: string): string {
  return text.trim() ? text : EMPTY_TURN;
}

export function toAnthropicTools(definitions: readonly AIToolDefinition[]): Tool[] | undefined {
  if (definitions.length === 0) return undefined;
  return definitions.map((definition) => ({
    name: definition.name,
    description: definition.description,
    input_schema: definition.parametersSchema as Tool['input_schema'],
  }));
}

export function fromAnthropicMessage(message: Pick<Message, 'content' | 'stop_reason'>): AIDecisionResult {
  if (message.stop_reason === 'refusal') {
    return { type: 'NO_ACTION', reason: 'The model declined to answer (refusal).' };
  }
  // Cut off mid-answer: a half-written reply or a tool call with missing arguments must not run.
  if (message.stop_reason === 'max_tokens') {
    return { type: 'NO_ACTION', reason: 'The reply was cut off by max_tokens.' };
  }

  const toolCalls = message.content.flatMap((block) =>
    block.type === 'tool_use' ? [{ id: block.id, name: block.name, arguments: toArguments(block.input) }] : [],
  );
  if (toolCalls.length > 0) return { type: 'TOOL_CALL', toolCalls };

  const text = message.content
    .map((block) => (block.type === 'text' ? block.text : ''))
    .join('')
    .trim();
  return text ? { type: 'MESSAGE', content: text } : { type: 'NO_ACTION', reason: 'The model returned no text.' };
}

function toArguments(input: unknown): Readonly<Record<string, unknown>> {
  return typeof input === 'object' && input !== null && !Array.isArray(input) ? (input as Record<string, unknown>) : {};
}
