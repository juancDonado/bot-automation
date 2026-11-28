import { z } from 'zod';
import type { TagsPort } from '@/application/ports/tags.port';
import type { ApiClient } from './api-client';
import { tagSchema } from './dto/tag.schema';

const oneSchema = z.object({ tag: tagSchema }).transform(({ tag }) => tag);

export function createTagsApi(client: ApiClient): TagsPort {
  const base = (tenantId: string) => `/portal/tenants/${encodeURIComponent(tenantId)}/tags`;
  const one = (tenantId: string, tagId: string) => `${base(tenantId)}/${encodeURIComponent(tagId)}`;
  return {
    async list(tenantId) {
      return (await client.get(base(tenantId), z.object({ tags: z.array(tagSchema) }))).tags;
    },
    create: (tenantId, input) => client.post(base(tenantId), oneSchema, input),
    update: (tenantId, tagId, input) => client.patch(one(tenantId, tagId), oneSchema, input),
    remove: (tenantId, tagId) => client.send('DELETE', one(tenantId, tagId)),
    autoTagExisting: (tenantId) =>
      client.post(`${base(tenantId)}/auto-tag`, z.object({ queued: z.number().int().nonnegative() })),
  };
}
