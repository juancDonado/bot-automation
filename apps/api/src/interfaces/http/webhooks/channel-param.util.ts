import { NotFoundException } from '@nestjs/common';
import { ChannelType } from '../../../domain';

const CHANNEL_BY_PARAM: Readonly<Record<string, ChannelType>> = {
  whatsapp: ChannelType.WHATSAPP,
  instagram: ChannelType.INSTAGRAM,
};

/** HTTP-layer input validation — the only place raw URL text becomes a domain ChannelType. */
export function parseChannelParam(channelParam: string): ChannelType {
  const channel = CHANNEL_BY_PARAM[channelParam.toLowerCase()];
  if (!channel) {
    throw new NotFoundException(`Unknown channel "${channelParam}".`);
  }
  return channel;
}
