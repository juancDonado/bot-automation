import type { AiEnginePort } from '@/application/ports/ai-engine.port';
import type { ApiClient } from './api-client';
import { aiEngineTestResultSchema, aiEngineViewSchema } from './dto/ai-engine.schema';

export function createAiEngineApi(client: ApiClient): AiEnginePort {
  const base = (tenantId: string) => `/portal/tenants/${encodeURIComponent(tenantId)}/ai-engine`;
  return {
    get: (tenantId) => client.get(base(tenantId), aiEngineViewSchema),
    save: (tenantId, input) => client.put(base(tenantId), aiEngineViewSchema, input),
    test: (tenantId) => client.post(`${base(tenantId)}/test`, aiEngineTestResultSchema),
  };
}
