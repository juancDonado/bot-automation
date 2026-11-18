import type { ChannelType } from '../messaging/message-channel.enum';
import type { ChannelConnectionResult } from '../portal/channel.read-model';

/** Checks with the provider that a channel's credentials work. Never echoes a secret in `reason`. */
export interface ChannelConnectionTesterPort {
  test(channel: ChannelType, credentials: Readonly<Record<string, string>>): Promise<ChannelConnectionResult>;
}
