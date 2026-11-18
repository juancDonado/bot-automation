import type { ChannelType } from '../messaging/message-channel.enum';
import type { Tenant } from '../tenant/tenant.entity';
import type { TenantChannelContext } from '../tenant/tenant-channel-context.interface';

export interface TenantRepositoryPort {
  findById(tenantId: string): Promise<Tenant | null>;
  findChannelContext(tenantId: string, channel: ChannelType): Promise<TenantChannelContext | null>;
}
