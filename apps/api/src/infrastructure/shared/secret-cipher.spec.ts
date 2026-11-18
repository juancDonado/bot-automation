import { randomBytes } from 'node:crypto';
import { decryptCredentials, encryptCredentials, SecretCipher } from './secret-cipher';

describe('SecretCipher', () => {
  const key = randomBytes(32);
  const cipher = new SecretCipher(key);

  it('round-trips a secret', () => {
    expect(cipher.decrypt(cipher.encrypt('EAAG-access-token'))).toBe('EAAG-access-token');
  });

  it('stores values with the enc:v1 prefix', () => {
    const stored = cipher.encrypt('EAAG-access-token');

    expect(stored.startsWith('enc:v1:')).toBe(true);
    expect(cipher.isEncrypted(stored)).toBe(true);
    expect(stored).not.toContain('EAAG');
  });

  it('uses a random IV: the same secret encrypts differently every time', () => {
    expect(cipher.encrypt('same')).not.toBe(cipher.encrypt('same'));
  });

  it('refuses tampered ciphertext without leaking the plaintext or the key', () => {
    const stored = cipher.encrypt('EAAG-access-token');
    const parts = stored.split(':');
    const body = Buffer.from(parts[4], 'base64');
    body[0] ^= 0xff;
    const tampered = [...parts.slice(0, 4), body.toString('base64')].join(':');

    let message = '';
    try {
      cipher.decrypt(tampered);
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).not.toBe('');
    expect(message).not.toContain('EAAG');
    expect(message).not.toContain(key.toString('base64'));
  });

  it('refuses a ciphertext produced with another key', () => {
    const other = new SecretCipher(randomBytes(32));

    expect(() => cipher.decrypt(other.encrypt('x'))).toThrow();
  });

  it('returns legacy plaintext values untouched (rows not yet migrated)', () => {
    expect(cipher.isEncrypted('plain-token')).toBe(false);
    expect(cipher.decrypt('plain-token')).toBe('plain-token');
  });

  it('rejects a key that is not 32 bytes', () => {
    expect(() => new SecretCipher(randomBytes(31))).toThrow();
    expect(() => SecretCipher.fromBase64Key(randomBytes(31).toString('base64'))).toThrow();
  });

  it('encrypts and decrypts every value of a credentials object, keeping the keys readable', () => {
    const stored = encryptCredentials({ phoneNumberId: '123', accessToken: 'EAAG' }, cipher);

    expect(Object.keys(stored)).toEqual(['phoneNumberId', 'accessToken']);
    expect(stored.accessToken.startsWith('enc:v1:')).toBe(true);
    expect(decryptCredentials(stored, cipher)).toEqual({ phoneNumberId: '123', accessToken: 'EAAG' });
  });
});
