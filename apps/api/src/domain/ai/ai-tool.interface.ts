/**
 * JSON-Schema-shaped tool description handed to the LLM so it can decide
 * whether and how to call backend capabilities (function calling).
 */
export interface AIToolDefinition {
  readonly name: string;
  readonly description: string;
  readonly parametersSchema: Readonly<Record<string, unknown>>;
}

export interface AIToolCall {
  readonly id: string;
  readonly name: string;
  readonly arguments: Readonly<Record<string, unknown>>;
}
