import { Logger } from '@nestjs/common';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const PREFIX = 'enc:v1:';
const ALGORITHM = 'aes-256-gcm';
const KEY_BYTES = 32;
const IV_BYTES = 12;

/**
 * AES-256-GCM for secrets at rest (channel credentials, webhook secrets).
 * Stored format: `enc:v1:<iv b64>:<auth tag b64>:<ciphertext b64>`.
 * Only persistence adapters use it: the rest of the app sees plaintext.
 * Error messages never include plaintext or key material.
 */
export class SecretCipher {
  private readonly logger = new Logger(SecretCipher.name);

  constructor(private readonly key: Buffer) {
    if (key.length !== KEY_BYTES) {
      throw new Error(`CREDENTIALS_ENCRYPTION_KEY must decode to ${KEY_BYTES} bytes.`);
    }
  }

  static fromBase64Key(base64Key: string): SecretCipher {
    return new SecretCipher(Buffer.from(base64Key, 'base64'));
  }

  isEncrypted(stored: string): boolean {
    return stored.startsWith(PREFIX);
  }

  encrypt(plain: string): string {
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv(ALGORITHM, this.key, iv);
    const ciphertext = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
    return `${PREFIX}${iv.toString('base64')}:${cipher.getAuthTag().toString('base64')}:${ciphertext.toString('base64')}`;
  }

  /** Legacy plaintext (no prefix) is returned as is until `pnpm secrets:encrypt` migrates it. */
  decrypt(stored: string): string {
    if (!this.isEncrypted(stored)) {
      this.logger.warn('Found an unencrypted secret at rest; run `pnpm secrets:encrypt`.');
      return stored;
    }
    const [iv, tag, ciphertext] = stored.slice(PREFIX.length).split(':');
    try {
      const decipher = createDecipheriv(ALGORITHM, this.key, Buffer.from(iv ?? '', 'base64'));
      decipher.setAuthTag(Buffer.from(tag ?? '', 'base64'));
      return Buffer.concat([decipher.update(Buffer.from(ciphertext ?? '', 'base64')), decipher.final()]).toString(
        'utf8',
      );
    } catch {
      throw new Error('A stored secret could not be decrypted (wrong CREDENTIALS_ENCRYPTION_KEY or tampered value).');
    }
  }
}

export function encryptCredentials(
  credentials: Readonly<Record<string, string>>,
  cipher: SecretCipher,
): Record<string, string> {
  return Object.fromEntries(Object.entries(credentials).map(([key, value]) => [key, cipher.encrypt(value)]));
}

export function decryptCredentials(
  stored: Readonly<Record<string, string>>,
  cipher: SecretCipher,
): Record<string, string> {
  return Object.fromEntries(Object.entries(stored).map(([key, value]) => [key, cipher.decrypt(value)]));
}
