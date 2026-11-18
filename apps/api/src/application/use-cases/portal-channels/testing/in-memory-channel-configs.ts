import type { ChannelConfigRepositoryPort, ChannelType, StoredChannelConfig } from '../../../../domain';

/** In-memory ChannelConfigRepositoryPort for the portal channel use case specs. */
export class InMemoryChannelConfigs implements ChannelConfigRepositoryPort {
  readonly rows = new Map<string, StoredChannelConfig>();

  seed(tenantId: string, config: StoredChannelConfig): this {
    this.rows.set(`${tenantId}:${config.channel}`, config);
    return this;
  }

  list(tenantId: string): Promise<readonly StoredChannelConfig[]> {
    return Promise.resolve([...this.rows].filter(([key]) => key.startsWith(`${tenantId}:`)).map(([, row]) => row));
  }

  find(tenantId: string, channel: ChannelType): Promise<StoredChannelConfig | null> {
    return Promise.resolve(this.rows.get(`${tenantId}:${channel}`) ?? null);
  }

  upsert(tenantId: string, channel: ChannelType, credentials: Readonly<Record<string, string>>): Promise<void> {
    const current = this.rows.get(`${tenantId}:${channel}`);
    this.rows.set(`${tenantId}:${channel}`, { channel, credentials, isActive: current?.isActive ?? true });
    return Promise.resolve();
  }

  setActive(tenantId: string, channel: ChannelType, isActive: boolean): Promise<void> {
    const current = this.rows.get(`${tenantId}:${channel}`);
    if (current) this.rows.set(`${tenantId}:${channel}`, { ...current, isActive });
    return Promise.resolve();
  }
}
