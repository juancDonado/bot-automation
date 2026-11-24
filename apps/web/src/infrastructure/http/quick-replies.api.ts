import { z } from 'zod';
import type { QuickRepliesPort } from '@/application/ports/quick-replies.port';
import type { ApiClient } from './api-client';
import { isoDate } from './dto/common.schema';

const quickReplySchema = z.object({ id: z.string(), title: z.string(), body: z.string(), updatedAt: isoDate });
const oneSchema = z.object({ quickReply: quickReplySchema }).transform(({ quickReply }) => quickReply);

export function createQuickRepliesApi(client: ApiClient): QuickRepliesPort {
  const base = (tenantId: string) => `/portal/tenants/${encodeURIComponent(tenantId)}/quick-replies`;
  const one = (tenantId: string, id: string) => `${base(tenantId)}/${encodeURIComponent(id)}`;
  return {
    async list(tenantId) {
      return (await client.get(base(tenantId), z.object({ quickReplies: z.array(quickReplySchema) }))).quickReplies;
    },
    create: (tenantId, input) => client.post(base(tenantId), oneSchema, input),
    update: (tenantId, id, input) => client.patch(one(tenantId, id), oneSchema, input),
    remove: (tenantId, id) => client.send('DELETE', one(tenantId, id)),
  };
}
