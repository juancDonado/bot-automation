import { Inject, Injectable } from '@nestjs/common';
import type { WorkflowToolAdminRepositoryPort } from '../../../domain';
import { ToolNotFoundError } from '../../errors/portal.errors';
import { WORKFLOW_TOOL_ADMIN_REPOSITORY_PORT } from '../../ports/injection-tokens';

/** Past runs stay in the audit log (it stores the tool name, not a reference). */
@Injectable()
export class DeleteToolUseCase {
  constructor(@Inject(WORKFLOW_TOOL_ADMIN_REPOSITORY_PORT) private readonly tools: WorkflowToolAdminRepositoryPort) {}

  async execute(tenantId: string, toolId: string): Promise<void> {
    if (!(await this.tools.find(tenantId, toolId))) throw new ToolNotFoundError(toolId);
    await this.tools.delete(tenantId, toolId);
  }
}
