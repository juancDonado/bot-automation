import type { ChannelType } from '../messaging/message-channel.enum';

/**
 * Per-tenant, per-channel runtime context (credentials + AI prompt scope).
 * Infrastructure adapters receive this instead of reading global config,
 * which is what keeps tenants isolated from each other.
 */
export interface TenantChannelContext {
  readonly tenantId: string;
  readonly channel: ChannelType;
  readonly credentials: Readonly<Record<string, string>>;
  readonly aiSystemPrompt: string;
  readonly isActive: boolean;
}
