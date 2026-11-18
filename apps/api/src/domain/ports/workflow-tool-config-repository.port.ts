import type { WorkflowToolConfig } from '../ai/workflow-tool-config.interface';

export interface WorkflowToolConfigRepositoryPort {
  /** Active workflow tools configured for the tenant. */
  listActive(tenantId: string): Promise<readonly WorkflowToolConfig[]>;
}
