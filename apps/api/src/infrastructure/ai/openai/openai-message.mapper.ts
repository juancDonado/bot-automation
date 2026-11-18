import type { ChatCompletionMessageParam, ChatCompletionTool } from 'openai/resources/chat/completions';
import type { AIToolDefinition, ConversationTurn } from '../../../domain';

/**
 * ConversationTurn only records a TOOL turn's result (role + content +
 * toolCallId) — it has no record of the assistant message that requested
 * the call, because the domain's ConversationTurn shape doesn't carry
 * tool_calls. OpenAI's Chat Completions API requires every 'tool' message to
 * follow an 'assistant' message that declares a matching tool_call id, so
 * each TOOL turn gets a synthetic single-call assistant message in front of
 * it purely to keep the thread structurally valid. The function name/args on
 * that synthetic message are placeholders: OpenAI does not re-validate past
 * tool_calls against the tools available in the current request.
 */
export function toOpenAIMessages(
  systemPrompt: string,
  history: readonly ConversationTurn[],
): ChatCompletionMessageParam[] {
  const messages: ChatCompletionMessageParam[] = [{ role: 'system', content: systemPrompt }];

  for (const turn of history) {
    if (turn.role === 'TOOL') {
      const toolCallId = turn.toolCallId ?? 'unknown';
      messages.push({
        role: 'assistant',
        content: null,
        tool_calls: [{ id: toolCallId, type: 'function', function: { name: 'tool_call', arguments: '{}' } }],
      });
      messages.push({ role: 'tool', tool_call_id: toolCallId, content: turn.content });
      continue;
    }

    messages.push({ role: roleToOpenAIRole(turn.role), content: turn.content });
  }

  return messages;
}

function roleToOpenAIRole(role: ConversationTurn['role']): 'system' | 'user' | 'assistant' {
  switch (role) {
    case 'USER':
      return 'user';
    case 'ASSISTANT':
      return 'assistant';
    case 'SYSTEM':
      return 'system';
    default:
      return 'user';
  }
}

export function toOpenAITools(definitions: readonly AIToolDefinition[]): ChatCompletionTool[] | undefined {
  if (definitions.length === 0) {
    return undefined;
  }

  return definitions.map((definition) => ({
    type: 'function',
    function: {
      name: definition.name,
      description: definition.description,
      parameters: definition.parametersSchema,
    },
  }));
}
