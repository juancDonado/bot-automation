import type { ConversationsPort } from '@/application/ports/conversations.port';
import type { ApiClient } from './api-client';
import { conversationDetailSchema, conversationPageSchema } from './dto/conversations.schema';

export function createConversationsApi(client: ApiClient): ConversationsPort {
  const base = (tenantId: string) => `/portal/tenants/${encodeURIComponent(tenantId)}/conversations`;
  return {
    list: (tenantId, filter, cursor) =>
      client.get(base(tenantId), conversationPageSchema, {
        search: filter.search || undefined,
        status: filter.status,
        channel: filter.channel,
        onlyLeads: filter.onlyLeads ? true : undefined,
        cursor,
      }),
    detail: (tenantId, conversationId) =>
      client.get(`${base(tenantId)}/${encodeURIComponent(conversationId)}`, conversationDetailSchema),
  };
}
