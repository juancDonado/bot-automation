import type { ToolInput, ToolView } from '../portal/tool.read-model';

/**
 * A company's workflow tools as the portal manages them. Every call is
 * scoped by tenantId (another company's toolId is "not found"). Encrypts the
 * secret on write and returns it only masked. Throws ToolNameTakenError on a
 * duplicate name and ToolNotFoundError for an unknown tool.
 */
export interface WorkflowToolAdminRepositoryPort {
  list(tenantId: string): Promise<readonly ToolView[]>;
  find(tenantId: string, toolId: string): Promise<ToolView | null>;
  create(tenantId: string, input: ToolInput): Promise<ToolView>;
  /** An absent field (or absent secret) keeps its stored value. */
  update(tenantId: string, toolId: string, patch: Partial<ToolInput>): Promise<ToolView>;
  delete(tenantId: string, toolId: string): Promise<void>;
}
