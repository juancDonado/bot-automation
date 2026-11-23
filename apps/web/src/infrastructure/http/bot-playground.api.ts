import { z } from 'zod';
import type { BotPlaygroundPort } from '@/application/ports/bot-playground.port';
import type { ApiClient } from './api-client';

const exchangeSchema = z.object({
  id: z.string(),
  systemPrompt: z.string(),
  message: z.string(),
  reply: z.string().nullable(),
  outcome: z.enum(['REPLIED', 'NO_ACTION', 'WOULD_HAND_OFF']),
  actions: z.array(
    z.object({
      tool: z.string(),
      arguments: z.record(z.unknown()),
      simulated: z.boolean(),
      succeeded: z.boolean(),
    }),
  ),
  at: z.coerce.date(),
});

const chatSchema = z.object({ exchanges: z.array(exchangeSchema) });

export function createBotPlaygroundApi(client: ApiClient): BotPlaygroundPort {
  const path = (tenantId: string) => `/portal/tenants/${encodeURIComponent(tenantId)}/bot/test`;
  return {
    chat: async (tenantId) => (await client.get(path(tenantId), chatSchema)).exchanges,
    send: (tenantId, input) => client.post(path(tenantId), exchangeSchema, input),
    clear: (tenantId) => client.send('DELETE', path(tenantId)),
  };
}
