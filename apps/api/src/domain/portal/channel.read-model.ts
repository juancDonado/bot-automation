import { ChannelType } from '../messaging/message-channel.enum';

export interface ChannelCredentialFields {
  /** Shown in full to the people who manage the channel. */
  readonly public: readonly string[];
  /** Write-only: the portal only ever shows them masked. */
  readonly secret: readonly string[];
}

/**
 * What a person types to connect each channel. WhatsApp also needs the business account id
 * (`businessAccountId`, the WABA) to read the company's message templates. Instagram replies through
 * `/me/messages`, so the access token already identifies the account and
 * no account id is needed. `verifyToken` is not here: the system generates it.
 */
export const CHANNEL_CREDENTIAL_FIELDS: Readonly<Record<ChannelType, ChannelCredentialFields>> = {
  [ChannelType.WHATSAPP]: { public: ['phoneNumberId', 'businessAccountId'], secret: ['accessToken', 'appSecret'] },
  [ChannelType.INSTAGRAM]: { public: [], secret: ['accessToken', 'appSecret'] },
};

/** Credential key holding the token Meta echoes back when subscribing the webhook. */
export const VERIFY_TOKEN_FIELD = 'verifyToken';

/** A channel config as persisted, with its credentials already decrypted. */
export interface StoredChannelConfig {
  readonly channel: ChannelType;
  readonly credentials: Readonly<Record<string, string>>;
  readonly isActive: boolean;
}

export interface ChannelWebhookView {
  /** URL to paste in Meta's webhook settings. */
  readonly callbackUrl: string;
  /** Shown in full: Meta needs it and it grants access to nothing. */
  readonly verifyToken: string;
}

/** A channel as the portal shows it; never carries a secret in clear. */
export interface ChannelView {
  readonly channel: ChannelType;
  readonly isConfigured: boolean;
  readonly isActive: boolean;
  readonly publicFields: Readonly<Record<string, string>>;
  readonly maskedSecrets: Readonly<Record<string, string>>;
  readonly webhook: ChannelWebhookView | null;
}

export type ChannelConnectionResult = { readonly ok: true } | { readonly ok: false; readonly reason: string };

/** What a secret looks like when shown: `••••` + last 4 characters (nothing for short ones). */
export function maskSecret(value: string): string {
  return value.length < 8 ? '••••' : `••••${value.slice(-4)}`;
}
