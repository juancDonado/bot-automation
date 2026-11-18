import { Inject, Injectable } from '@nestjs/common';
import type { ChannelConfigRepositoryPort, ChannelView, TenantRepositoryPort } from '../../../domain';
import { TenantNotFoundError } from '../../errors/application.error';
import {
  CHANNEL_CONFIG_REPOSITORY_PORT,
  PUBLIC_API_BASE_URL,
  TENANT_REPOSITORY_PORT,
} from '../../ports/injection-tokens';
import { PORTAL_CHANNELS, toChannelView } from './channel-view';

/** Every channel the portal offers, configured or not. */
@Injectable()
export class ListChannelsUseCase {
  constructor(
    @Inject(TENANT_REPOSITORY_PORT) private readonly tenants: TenantRepositoryPort,
    @Inject(CHANNEL_CONFIG_REPOSITORY_PORT) private readonly configs: ChannelConfigRepositoryPort,
    @Inject(PUBLIC_API_BASE_URL) private readonly publicApiBaseUrl: string,
  ) {}

  async execute(tenantId: string): Promise<ChannelView[]> {
    if (!(await this.tenants.findById(tenantId))) throw new TenantNotFoundError(tenantId);
    const stored = await this.configs.list(tenantId);
    return PORTAL_CHANNELS.map((channel) =>
      toChannelView(tenantId, channel, stored.find((row) => row.channel === channel) ?? null, this.publicApiBaseUrl),
    );
  }
}
