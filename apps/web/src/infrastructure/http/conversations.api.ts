import { z } from 'zod';
import type { ConversationsPort } from '@/application/ports/conversations.port';
import type { ApiClient } from './api-client';
import {
  contactProfileResponseSchema,
  conversationCountsSchema,
  conversationDetailSchema,
  conversationPageSchema,
  sentMessageSchema,
  summaryResponseSchema,
} from './dto/conversations.schema';
import { tagSchema } from './dto/tag.schema';

export function createConversationsApi(client: ApiClient): ConversationsPort {
  const base = (tenantId: string) => `/portal/tenants/${encodeURIComponent(tenantId)}/conversations`;
  const one = (tenantId: string, conversationId: string) => `${base(tenantId)}/${encodeURIComponent(conversationId)}`;
  return {
    list: (tenantId, filter, cursor) =>
      client.get(base(tenantId), conversationPageSchema, {
        search: filter.search || undefined,
        status: filter.status,
        channel: filter.channel,
        onlyLeads: filter.onlyLeads ? true : undefined,
        tagId: filter.tagId,
        view: filter.view && filter.view !== 'all' ? filter.view : undefined,
        sort: filter.sort === 'oldest' ? 'oldest' : undefined,
        cursor,
      }),
    detail: (tenantId, conversationId) => client.get(one(tenantId, conversationId), conversationDetailSchema),
    contact: (tenantId, conversationId) =>
      client.get(`${one(tenantId, conversationId)}/contact`, contactProfileResponseSchema),
    counts: (tenantId) => client.get(`${base(tenantId)}/counts`, conversationCountsSchema),
    take: (tenantId, conversationId) => client.post(`${one(tenantId, conversationId)}/take`, conversationDetailSchema),
    reply: (tenantId, conversationId, text) =>
      client.post(`${one(tenantId, conversationId)}/messages`, sentMessageSchema, { text }),
    summarize: (tenantId, conversationId) =>
      client.post(`${one(tenantId, conversationId)}/summary`, summaryResponseSchema),
    suggestReply: async (tenantId, conversationId) =>
      (await client.post(`${one(tenantId, conversationId)}/suggest-reply`, z.object({ text: z.string() }))).text,
    sendTemplate: (tenantId, conversationId, choice) =>
      client.post(`${one(tenantId, conversationId)}/template`, sentMessageSchema, choice),
    setTags: async (tenantId, conversationId, tagIds) =>
      (await client.put(`${one(tenantId, conversationId)}/tags`, z.object({ tags: z.array(tagSchema) }), { tagIds }))
        .tags,
    release: (tenantId, conversationId) =>
      client.post(`${one(tenantId, conversationId)}/release`, conversationDetailSchema),
  };
}
