/** What the platform admin types to give a company a workflow tool (n8n, Make, Zapier...). */
export interface ToolInput {
  /** Name the LLM sees: [a-zA-Z0-9_-]{1,64}, unique per company, not a built-in tool's. */
  readonly name: string;
  readonly description: string;
  /** JSON Schema of the arguments; must be `type: 'object'`. */
  readonly parametersSchema: Readonly<Record<string, unknown>>;
  readonly webhookUrl: string;
  /** Stored encrypted; shown only masked. */
  readonly webhookSecret: string;
  readonly timeoutMs: number;
  readonly isActive: boolean;
  readonly countsAsLead: boolean;
  /** Only reads data: the bot playground runs it for real. */
  readonly readOnly: boolean;
}

export const TOOL_NAME_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;
export const MIN_TOOL_TIMEOUT_MS = 1_000;
export const MAX_TOOL_TIMEOUT_MS = 30_000;

/** A company tool as the portal shows it: the secret only masked. */
export interface ToolView {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly parametersSchema: Readonly<Record<string, unknown>>;
  readonly webhookUrl: string;
  readonly webhookSecretMasked: string;
  readonly timeoutMs: number;
  readonly isActive: boolean;
  readonly countsAsLead: boolean;
  /** Only reads data: the bot playground runs it for real. */
  readonly readOnly: boolean;
}
