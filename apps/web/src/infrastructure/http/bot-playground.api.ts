import { z } from 'zod';
import type { BotPlaygroundPort } from '@/application/ports/bot-playground.port';
import type { ApiClient } from './api-client';

const replySchema = z.object({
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
});

export function createBotPlaygroundApi(client: ApiClient): BotPlaygroundPort {
  return {
    send: (tenantId, input) =>
      client.post(`/portal/tenants/${encodeURIComponent(tenantId)}/bot/test`, replySchema, input),
  };
}
