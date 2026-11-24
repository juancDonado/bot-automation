/**
 * A tenant's AI tool implemented by an external workflow (n8n, Make,
 * Zapier...) behind an HTTP webhook. name/description/parametersSchema are
 * what the LLM sees; the rest tells the bot how to call the workflow.
 */
export interface WorkflowToolConfig {
  readonly tenantId: string;
  readonly name: string;
  readonly description: string;
  readonly parametersSchema: Readonly<Record<string, unknown>>;
  readonly webhookUrl: string;
  readonly webhookSecret: string;
  readonly timeoutMs: number;
  /** Successful runs count as a lead in the portal metrics. */
  readonly countsAsLead: boolean;
  /** Only reads data: the bot playground runs it for real instead of simulating it. */
  readonly readOnly: boolean;
}
