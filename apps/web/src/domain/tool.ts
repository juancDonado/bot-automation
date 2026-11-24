/** A company tool backed by an external workflow (n8n, Make, Zapier...). */
export interface ToolInput {
  /** Name the AI sees: letters, digits, _ and - (1 to 64). */
  readonly name: string;
  readonly description: string;
  /** JSON Schema of the arguments; must be `{"type": "object", ...}`. */
  readonly parametersSchema: Readonly<Record<string, unknown>>;
  readonly webhookUrl: string;
  /** Write-only. Empty on edit = keep the stored one. */
  readonly webhookSecret: string;
  readonly timeoutMs: number;
  readonly isActive: boolean;
  /** Successful runs count as a lead in the metrics. */
  readonly countsAsLead: boolean;
  /** Only reads data (a catalog search): "Prueba tu bot" runs it for real. */
  readonly readOnly: boolean;
}

export interface Tool extends Omit<ToolInput, 'webhookSecret'> {
  readonly id: string;
  readonly webhookSecretMasked: string;
}

export const TOOL_NAME_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;
export const MIN_TOOL_TIMEOUT_MS = 1_000;
export const MAX_TOOL_TIMEOUT_MS = 30_000;
export const DEFAULT_TOOL_TIMEOUT_MS = 10_000;

export type SchemaParseResult =
  | { readonly ok: true; readonly schema: Readonly<Record<string, unknown>> }
  | { readonly ok: false; readonly error: string };

/** Reads the parameters typed as JSON; the AI provider only accepts an object schema. */
export function parseParametersSchema(text: string): SchemaParseResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: 'No es un JSON válido' };
  }
  if (
    typeof parsed !== 'object' ||
    parsed === null ||
    Array.isArray(parsed) ||
    !('type' in parsed) ||
    parsed.type !== 'object'
  ) {
    return { ok: false, error: 'Tiene que ser un objeto: {"type": "object", ...}' };
  }
  return { ok: true, schema: parsed };
}

/**
 * Webhooks get customer data: HTTPS, or plain HTTP only to a host that cannot
 * be on the public internet (localhost, 127.0.0.1 or a single-label name such
 * as a Docker service). Same rule the backend enforces.
 */
export function isAllowedWebhookUrl(value: string): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol === 'https:') return true;
  return (
    url.protocol === 'http:' &&
    (url.hostname === 'localhost' || url.hostname === '127.0.0.1' || !url.hostname.includes('.'))
  );
}
