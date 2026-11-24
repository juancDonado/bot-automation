import type { TenantWorkflowTool as PrismaTenantWorkflowTool } from '@prisma/client';
import type { ToolView, WorkflowToolConfig } from '../../../domain';
import { maskSecret } from '../../../domain';
import type { SecretCipher } from '../../shared/secret-cipher';

export function toDomainWorkflowToolConfig(row: PrismaTenantWorkflowTool, cipher: SecretCipher): WorkflowToolConfig {
  return {
    tenantId: row.tenantId,
    name: row.name,
    description: row.description,
    // Shape is validated when the tool is built (WorkflowToolSource), not here.
    parametersSchema: row.parametersSchema as Readonly<Record<string, unknown>>,
    webhookUrl: row.webhookUrl,
    webhookSecret: cipher.decrypt(row.webhookSecret),
    timeoutMs: row.timeoutMs,
    countsAsLead: row.countsAsLead,
    readOnly: row.readOnly,
  };
}

/** Portal view of a tool: the webhook secret leaves this layer only masked. */
export function toToolView(row: PrismaTenantWorkflowTool, cipher: SecretCipher): ToolView {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    parametersSchema: row.parametersSchema as Readonly<Record<string, unknown>>,
    webhookUrl: row.webhookUrl,
    webhookSecretMasked: maskSecret(cipher.decrypt(row.webhookSecret)),
    timeoutMs: row.timeoutMs,
    isActive: row.isActive,
    countsAsLead: row.countsAsLead,
    readOnly: row.readOnly,
  };
}
