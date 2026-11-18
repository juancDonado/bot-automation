import type { ChannelType } from '../messaging/message-channel.enum';
import type { StoredChannelConfig } from '../portal/channel.read-model';

/** Channel credentials as the portal manages them. Encryption is the adapter's job. */
export interface ChannelConfigRepositoryPort {
  list(tenantId: string): Promise<readonly StoredChannelConfig[]>;
  find(tenantId: string, channel: ChannelType): Promise<StoredChannelConfig | null>;
  /** Replaces the whole credentials object (creating the config, active, if missing). */
  upsert(tenantId: string, channel: ChannelType, credentials: Readonly<Record<string, string>>): Promise<void>;
  setActive(tenantId: string, channel: ChannelType, isActive: boolean): Promise<void>;
}
