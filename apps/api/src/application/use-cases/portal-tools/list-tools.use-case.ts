import { Inject, Injectable } from '@nestjs/common';
import type { ToolView, WorkflowToolAdminRepositoryPort } from '../../../domain';
import { WORKFLOW_TOOL_ADMIN_REPOSITORY_PORT } from '../../ports/injection-tokens';

@Injectable()
export class ListToolsUseCase {
  constructor(@Inject(WORKFLOW_TOOL_ADMIN_REPOSITORY_PORT) private readonly tools: WorkflowToolAdminRepositoryPort) {}

  execute(tenantId: string): Promise<readonly ToolView[]> {
    return this.tools.list(tenantId);
  }
}
