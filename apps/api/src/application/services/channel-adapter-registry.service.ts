import { Inject, Injectable } from '@nestjs/common';
import type { ChannelAdapterPort, ChannelType } from '../../domain';
import { ChannelAdapterNotRegisteredError } from '../errors/application.error';
import { CHANNEL_ADAPTERS } from '../ports/injection-tokens';

@Injectable()
export class ChannelAdapterRegistryService {
  private readonly adaptersByChannel: ReadonlyMap<ChannelType, ChannelAdapterPort>;

  constructor(@Inject(CHANNEL_ADAPTERS) adapters: readonly ChannelAdapterPort[]) {
    this.adaptersByChannel = new Map(adapters.map((adapter) => [adapter.channel, adapter]));
  }

  resolve(channel: ChannelType): ChannelAdapterPort {
    const adapter = this.adaptersByChannel.get(channel);
    if (!adapter) {
      throw new ChannelAdapterNotRegisteredError(channel);
    }
    return adapter;
  }
}
