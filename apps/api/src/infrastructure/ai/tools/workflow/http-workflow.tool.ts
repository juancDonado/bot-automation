import { createHash } from 'node:crypto';
import type {
  AIToolCall,
  AIToolDefinition,
  AIToolExecutionContext,
  AIToolExecutionResult,
  AIToolHandlerPort,
  WorkflowToolConfig,
} from '../../../../domain';

/** Bigger responses would flood the LLM context; the workflow should return a summary. */
const MAX_RESPONSE_BYTES = 16 * 1024;
const MAX_ERROR_DETAIL_CHARS = 300;

/** JSON with object keys sorted, so equal arguments always hash the same. */
function stableStringify(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(',')}]`;
  }
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, item]) => `${JSON.stringify(key)}:${stableStringify(item)}`);
    return `{${entries.join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

/**
 * Names listed in the schema's `required` that are absent, null or blank
 * strings in the arguments the LLM produced.
 */
export function missingRequiredArguments(
  parametersSchema: Readonly<Record<string, unknown>>,
  args: Readonly<Record<string, unknown>>,
): string[] {
  const required = Array.isArray(parametersSchema.required) ? parametersSchema.required : [];
  return required
    .filter((name): name is string => typeof name === 'string')
    .filter((name) => {
      const value = args[name];
      return value === undefined || value === null || (typeof value === 'string' && value.trim() === '');
    });
}

/**
 * Same inbound message + same tool + same arguments => same key, across job
 * retries and webhook redeliveries. The workflow uses it to avoid doing the
 * same side effect twice (e.g. registering the same lead).
 */
export function workflowIdempotencyKey(call: AIToolCall, context: AIToolExecutionContext): string {
  return createHash('sha256')
    .update([context.tenantId, context.inboundExternalMessageId, call.name, stableStringify(call.arguments)].join('\n'))
    .digest('hex');
}

/**
 * AI tool whose behavior lives in an external workflow (n8n, Make, Zapier...).
 * POSTs the call to the tenant's webhook and hands the JSON response back to
 * the LLM. Every failure (timeout, HTTP error, invalid response) becomes a
 * failed result instead of an exception, so the AI can tell the customer.
 */
export class HttpWorkflowTool implements AIToolHandlerPort {
  readonly definition: AIToolDefinition;
  readonly countsAsLead: boolean;
  /** A read-only workflow (catalog search) runs for real in the bot playground. */
  readonly sideEffects: boolean;

  constructor(private readonly config: WorkflowToolConfig) {
    this.countsAsLead = config.countsAsLead;
    this.sideEffects = !config.readOnly;
    this.definition = {
      name: config.name,
      description: config.description,
      parametersSchema: config.parametersSchema,
    };
  }

  async execute(call: AIToolCall, context: AIToolExecutionContext): Promise<AIToolExecutionResult> {
    // Small models call tools before they have the data ("" or missing fields);
    // never let that reach the workflow as a side effect (e.g. an empty lead).
    const missing = missingRequiredArguments(this.config.parametersSchema, call.arguments);
    if (missing.length > 0) {
      return this.failed(
        call,
        `Missing required argument(s): ${missing.join(', ')}. Ask the customer for them, then call ${call.name} again.`,
      );
    }

    const idempotencyKey = workflowIdempotencyKey(call, context);

    let response: Response;
    try {
      response = await fetch(this.config.webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Webhook-Secret': this.config.webhookSecret,
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify({
          tool: call.name,
          // Not "arguments": n8n's expression sandbox blocks that property name.
          input: call.arguments,
          tenantId: context.tenantId,
          conversationId: context.conversationId,
          channel: context.channel,
          contact: context.contact,
          inboundMessageId: context.inboundExternalMessageId,
          idempotencyKey,
        }),
        signal: AbortSignal.timeout(this.config.timeoutMs),
      });
    } catch (error) {
      const timedOut = error instanceof Error && error.name === 'TimeoutError';
      return this.failed(
        call,
        timedOut
          ? `Workflow did not respond within ${this.config.timeoutMs} ms.`
          : `Workflow could not be reached: ${error instanceof Error ? error.message : String(error)}.`,
      );
    }

    const text = await response.text();
    if (!response.ok) {
      return this.failed(call, `Workflow returned HTTP ${response.status}: ${text.slice(0, MAX_ERROR_DETAIL_CHARS)}`);
    }
    if (Buffer.byteLength(text, 'utf8') > MAX_RESPONSE_BYTES) {
      return this.failed(call, `Workflow response exceeds ${MAX_RESPONSE_BYTES} bytes.`);
    }

    const output = this.parseOutput(text);
    if (!output) {
      return this.failed(call, 'Workflow returned a response that is not JSON.');
    }
    return { toolCallId: call.id, toolName: call.name, succeeded: true, output };
  }

  /** Empty body => {}; a JSON object as is; any other JSON value wrapped in { result }. */
  private parseOutput(text: string): Readonly<Record<string, unknown>> | null {
    if (!text.trim()) {
      return {};
    }
    try {
      const parsed: unknown = JSON.parse(text);
      return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : { result: parsed };
    } catch {
      return null;
    }
  }

  private failed(call: AIToolCall, errorMessage: string): AIToolExecutionResult {
    return { toolCallId: call.id, toolName: call.name, succeeded: false, output: {}, errorMessage };
  }
}
