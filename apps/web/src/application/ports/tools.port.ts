import type { Tool, ToolInput } from '@/domain/tool';

export interface ToolsPort {
  list(tenantId: string): Promise<Tool[]>;
  create(tenantId: string, input: ToolInput): Promise<Tool>;
  /** An absent `webhookSecret` keeps the stored one. */
  update(tenantId: string, toolId: string, patch: Partial<ToolInput>): Promise<Tool>;
  remove(tenantId: string, toolId: string): Promise<void>;
}
