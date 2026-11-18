import { Inject, Injectable } from '@nestjs/common';
import type {
  ChannelConfigRepositoryPort,
  ChannelConnectionResult,
  ChannelConnectionTesterPort,
  ChannelType,
} from '../../../domain';
import { ChannelNotConfiguredError } from '../../errors/portal.errors';
import { CHANNEL_CONFIG_REPOSITORY_PORT, CHANNEL_CONNECTION_TESTER_PORT } from '../../ports/injection-tokens';

/** Checks the stored credentials against the provider ("Probar conexión"). */
@Injectable()
export class TestChannelConnectionUseCase {
  constructor(
    @Inject(CHANNEL_CONFIG_REPOSITORY_PORT) private readonly configs: ChannelConfigRepositoryPort,
    @Inject(CHANNEL_CONNECTION_TESTER_PORT) private readonly tester: ChannelConnectionTesterPort,
  ) {}

  async execute(tenantId: string, channel: ChannelType): Promise<ChannelConnectionResult> {
    const stored = await this.configs.find(tenantId, channel);
    if (!stored) throw new ChannelNotConfiguredError(channel);
    return this.tester.test(channel, stored.credentials);
  }
}
