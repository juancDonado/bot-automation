import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { CHANNEL_ADAPTERS } from '../../application';
import type { ChannelAdapterPort } from '../../domain';
import { InstagramChannelAdapter } from './instagram/instagram-channel.adapter';
import { MockOutboundChannelAdapter } from './mock/mock-outbound-channel.adapter';
import { WhatsAppChannelAdapter } from './whatsapp/whatsapp-channel.adapter';

const OUTBOUND_MODES = ['live', 'mock'] as const;
type OutboundMode = (typeof OUTBOUND_MODES)[number];

function outboundMode(config: ConfigService): OutboundMode {
  const mode = config.get<string>('CHANNEL_OUTBOUND_MODE', 'live');
  if (!OUTBOUND_MODES.includes(mode as OutboundMode)) {
    throw new Error(`Invalid CHANNEL_OUTBOUND_MODE "${mode}". Expected one of: ${OUTBOUND_MODES.join(', ')}.`);
  }
  return mode as OutboundMode;
}

@Module({
  imports: [ConfigModule],
  providers: [
    WhatsAppChannelAdapter,
    InstagramChannelAdapter,
    {
      provide: CHANNEL_ADAPTERS,
      useFactory: (
        config: ConfigService,
        whatsapp: WhatsAppChannelAdapter,
        instagram: InstagramChannelAdapter,
      ): ChannelAdapterPort[] => {
        const adapters: ChannelAdapterPort[] = [whatsapp, instagram];
        return outboundMode(config) === 'mock'
          ? adapters.map((adapter) => new MockOutboundChannelAdapter(adapter))
          : adapters;
      },
      inject: [ConfigService, WhatsAppChannelAdapter, InstagramChannelAdapter],
    },
  ],
  exports: [CHANNEL_ADAPTERS],
})
export class ChannelsModule {}
