/**
 * Some OpenAI-compatible models (notably small local ones served by Ollama)
 * sometimes write a tool call as plain text instead of using `tool_calls`,
 * e.g. `{"name": "get_order_status", "parameters": {"orderId": "ORD-1"}}`.
 * Sent as a reply, that JSON would reach the customer. This detects it.
 */
export type TextToolCall =
  | { readonly kind: 'known'; readonly name: string; readonly arguments: Readonly<Record<string, unknown>> }
  | { readonly kind: 'unknown'; readonly name: string };

const CODE_FENCE = /^```(?:json)?\s*([\s\S]*?)\s*```$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * The JSON object the text starts with (balanced braces, string-aware), or
 * null. Models sometimes append an explanation after the fake call, e.g.
 * `{"name": "x", "parameters": {}}\n\n(Note: ...)`.
 */
function leadingJsonObject(text: string): string | null {
  if (!text.startsWith('{')) {
    return null;
  }
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === '"') inString = false;
    } else if (char === '"') {
      inString = true;
    } else if (char === '{') {
      depth++;
    } else if (char === '}' && --depth === 0) {
      return text.slice(0, i + 1);
    }
  }
  return null;
}

/**
 * null when the content is a normal message. A message that STARTS with a
 * JSON tool call is treated as one even if text follows it (that trailing
 * text is the model talking to itself, never meant for the customer).
 */
export function parseTextToolCall(content: string, availableToolNames: ReadonlySet<string>): TextToolCall | null {
  const trimmed = content.trim();
  const body = leadingJsonObject((CODE_FENCE.exec(trimmed)?.[1] ?? trimmed).trim());
  if (!body) {
    return null;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    return null;
  }
  if (!isRecord(parsed) || typeof parsed.name !== 'string') {
    return null;
  }

  const rawArguments = parsed.parameters ?? parsed.arguments ?? {};
  if (!isRecord(rawArguments)) {
    return null;
  }
  return availableToolNames.has(parsed.name)
    ? { kind: 'known', name: parsed.name, arguments: rawArguments }
    : { kind: 'unknown', name: parsed.name };
}
