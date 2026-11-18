import { Module } from '@nestjs/common';
import { AI_TOOL_HANDLERS, TENANT_TOOL_SOURCE_PORT } from '../../../application';
import { HandoffModule } from '../../handoff/handoff.module';
import { PersistenceModule } from '../../persistence/persistence.module';
import { EscalateToHumanTool } from './escalate-to-human.tool';
import { GetOrderStatusTool } from './get-order-status.tool';
import { WorkflowToolSource } from './workflow/workflow-tool-source.adapter';

/**
 * Registers the AI tools. Two kinds:
 * - Built-in (every tenant): implement AIToolHandlerPort, add it as a provider
 *   here and list it in the AI_TOOL_HANDLERS useFactory below.
 * - Per tenant: rows in tenant_workflow_tools (n8n/Make/Zapier webhooks),
 *   turned into tools at runtime by WorkflowToolSource. No code change needed.
 * AiToolHandlerRegistryService merges both for each tenant.
 */
@Module({
  imports: [PersistenceModule, HandoffModule],
  providers: [
    GetOrderStatusTool,
    EscalateToHumanTool,
    {
      provide: AI_TOOL_HANDLERS,
      useFactory: (getOrderStatusTool: GetOrderStatusTool, escalateToHumanTool: EscalateToHumanTool) => [
        getOrderStatusTool,
        escalateToHumanTool,
      ],
      inject: [GetOrderStatusTool, EscalateToHumanTool],
    },
    { provide: TENANT_TOOL_SOURCE_PORT, useClass: WorkflowToolSource },
  ],
  exports: [AI_TOOL_HANDLERS, TENANT_TOOL_SOURCE_PORT],
})
export class ToolsModule {}
