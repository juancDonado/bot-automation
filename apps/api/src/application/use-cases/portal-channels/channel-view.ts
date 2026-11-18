import type { ChannelType, ChannelView, StoredChannelConfig } from '../../../domain';
import { CHANNEL_CREDENTIAL_FIELDS, maskSecret, VERIFY_TOKEN_FIELD } from '../../../domain';

/** Channels the portal always shows, configured or not, in this order. */
export const PORTAL_CHANNELS: readonly ChannelType[] = Object.keys(CHANNEL_CREDENTIAL_FIELDS) as ChannelType[];

function pick(
  credentials: Readonly<Record<string, string>>,
  fields: readonly string[],
  show: (value: string) => string,
): Record<string, string> {
  return Object.fromEntries(
    fields.filter((field) => credentials[field] !== undefined).map((field) => [field, show(credentials[field])]),
  );
}

/** Builds what the portal shows of a channel: public fields in full, secrets masked, never in clear. */
export function toChannelView(
  tenantId: string,
  channel: ChannelType,
  stored: StoredChannelConfig | null,
  publicApiBaseUrl: string,
): ChannelView {
  if (!stored) {
    return { channel, isConfigured: false, isActive: false, publicFields: {}, maskedSecrets: {}, webhook: null };
  }
  const fields = CHANNEL_CREDENTIAL_FIELDS[channel];
  const verifyToken = stored.credentials[VERIFY_TOKEN_FIELD];
  return {
    channel,
    isConfigured: true,
    isActive: stored.isActive,
    publicFields: pick(stored.credentials, fields.public, (value) => value),
    maskedSecrets: pick(stored.credentials, fields.secret, maskSecret),
    webhook: verifyToken
      ? {
          callbackUrl: `${publicApiBaseUrl.replace(/\/+$/, '')}/webhooks/${channel.toLowerCase()}/${tenantId}`,
          verifyToken,
        }
      : null,
  };
}
