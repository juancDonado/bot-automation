import { Inject, Injectable, Logger } from '@nestjs/common';
import { WORKFLOW_TOOL_CONFIG_REPOSITORY_PORT } from '../../../../application';
import type {
  AIToolHandlerPort,
  TenantToolSourcePort,
  WorkflowToolConfig,
  WorkflowToolConfigRepositoryPort,
} from '../../../../domain';
import { HttpWorkflowTool } from './http-workflow.tool';

/** Function-calling tool names accepted by OpenAI-compatible APIs. */
const TOOL_NAME_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;

/** Why a stored config can't become a tool, or null when it is usable. */
export function invalidWorkflowToolReason(config: WorkflowToolConfig): string | null {
  if (!TOOL_NAME_PATTERN.test(config.name)) {
    return 'name must match [a-zA-Z0-9_-]{1,64}';
  }
  if (config.parametersSchema.type !== 'object') {
    return 'parametersSchema must be a JSON Schema with type "object"';
  }
  let url: URL;
  try {
    url = new URL(config.webhookUrl);
  } catch {
    return 'webhookUrl is not a valid URL';
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    return 'webhookUrl must be http(s)';
  }
  if (config.timeoutMs <= 0) {
    return 'timeoutMs must be positive';
  }
  return null;
}

/**
 * Builds each tenant's workflow tools from its stored configuration. A broken
 * row is skipped (and logged) instead of failing the whole conversation.
 */
@Injectable()
export class WorkflowToolSource implements TenantToolSourcePort {
  private readonly logger = new Logger(WorkflowToolSource.name);

  constructor(
    @Inject(WORKFLOW_TOOL_CONFIG_REPOSITORY_PORT) private readonly configs: WorkflowToolConfigRepositoryPort,
  ) {}

  async toolsFor(tenantId: string): Promise<readonly AIToolHandlerPort[]> {
    const configs = await this.configs.listActive(tenantId);
    return configs.flatMap((config) => {
      const reason = invalidWorkflowToolReason(config);
      if (reason) {
        this.logger.warn(`Skipping workflow tool "${config.name}" of tenant "${tenantId}": ${reason}.`);
        return [];
      }
      return [new HttpWorkflowTool(config)];
    });
  }
}
