import { Inject, Injectable } from '@nestjs/common';
import type { ChannelConfigRepositoryPort, ChannelType, ChannelView } from '../../../domain';
import { ChannelNotConfiguredError } from '../../errors/portal.errors';
import { CHANNEL_CONFIG_REPOSITORY_PORT, PUBLIC_API_BASE_URL } from '../../ports/injection-tokens';
import { toChannelView } from './channel-view';

/** Turns a configured channel on or off; the bot ignores messages of an inactive channel. */
@Injectable()
export class SetChannelActiveUseCase {
  constructor(
    @Inject(CHANNEL_CONFIG_REPOSITORY_PORT) private readonly configs: ChannelConfigRepositoryPort,
    @Inject(PUBLIC_API_BASE_URL) private readonly publicApiBaseUrl: string,
  ) {}

  async execute(tenantId: string, channel: ChannelType, isActive: boolean): Promise<ChannelView> {
    if (!(await this.configs.find(tenantId, channel))) throw new ChannelNotConfiguredError(channel);
    await this.configs.setActive(tenantId, channel, isActive);
    return toChannelView(tenantId, channel, await this.configs.find(tenantId, channel), this.publicApiBaseUrl);
  }
}
