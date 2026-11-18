import type { Channel, ChannelSaveInput, ChannelView, ConnectionResult } from '@/domain/channel';

export interface ChannelsPort {
  /** Every channel the portal offers, configured or not. */
  list(tenantId: string): Promise<ChannelView[]>;
  save(tenantId: string, channel: Channel, input: ChannelSaveInput): Promise<ChannelView>;
  setActive(tenantId: string, channel: Channel, isActive: boolean): Promise<ChannelView>;
  /** Asks the provider whether the stored credentials work. */
  test(tenantId: string, channel: Channel): Promise<ConnectionResult>;
}
