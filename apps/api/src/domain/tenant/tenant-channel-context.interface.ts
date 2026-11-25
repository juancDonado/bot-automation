import type { ChannelType } from '../messaging/message-channel.enum';
import type { BusinessHours } from './business-hours';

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
  /** When the team of the company attends; absent = no schedule (always open). */
  readonly businessHours?: BusinessHours;
  /** What the customer reads on a hand-off out of hours; null/absent = the default text. */
  readonly outOfHoursMessage?: string | null;
}
