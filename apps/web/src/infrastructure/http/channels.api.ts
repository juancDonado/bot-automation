import type { ChannelsPort } from '@/application/ports/channels.port';
import type { ApiClient } from './api-client';
import { channelListSchema, channelViewSchema, connectionResultSchema } from './dto/channels.schema';

export function createChannelsApi(client: ApiClient): ChannelsPort {
  const base = (tenantId: string) => `/portal/tenants/${encodeURIComponent(tenantId)}/channels`;
  return {
    async list(tenantId) {
      return (await client.get(base(tenantId), channelListSchema)).channels;
    },
    save: (tenantId, channel, input) => client.put(`${base(tenantId)}/${channel}`, channelViewSchema, input),
    setActive: (tenantId, channel, isActive) =>
      client.patch(`${base(tenantId)}/${channel}`, channelViewSchema, { isActive }),
    test: (tenantId, channel) => client.post(`${base(tenantId)}/${channel}/test`, connectionResultSchema),
  };
}
