import { z } from 'zod';
import type { ToolsPort } from '@/application/ports/tools.port';
import type { ApiClient } from './api-client';

const toolSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  parametersSchema: z.record(z.unknown()),
  webhookUrl: z.string(),
  webhookSecretMasked: z.string(),
  timeoutMs: z.number(),
  isActive: z.boolean(),
  countsAsLead: z.boolean(),
  readOnly: z.boolean(),
});

export function createToolsApi(client: ApiClient): ToolsPort {
  const base = (tenantId: string) => `/portal/tenants/${encodeURIComponent(tenantId)}/tools`;
  return {
    async list(tenantId) {
      return (await client.get(base(tenantId), z.object({ tools: z.array(toolSchema) }))).tools;
    },
    create: (tenantId, input) => client.post(base(tenantId), toolSchema, input),
    update: (tenantId, toolId, patch) =>
      client.patch(`${base(tenantId)}/${encodeURIComponent(toolId)}`, toolSchema, patch),
    remove: (tenantId, toolId) => client.send('DELETE', `${base(tenantId)}/${encodeURIComponent(toolId)}`),
  };
}
