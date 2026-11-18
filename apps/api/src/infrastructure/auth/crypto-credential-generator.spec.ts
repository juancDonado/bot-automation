import { CryptoCredentialGenerator } from './crypto-credential-generator';

describe('CryptoCredentialGenerator', () => {
  const generator = new CryptoCredentialGenerator();

  it('generates a 16-character base62 temporary password', () => {
    expect(generator.temporaryPassword()).toMatch(/^[A-Za-z0-9]{16}$/);
  });

  it('generates a different temporary password every time', () => {
    expect(generator.temporaryPassword()).not.toBe(generator.temporaryPassword());
  });

  it('generates a 32-byte hex verify token', () => {
    expect(generator.verifyToken()).toMatch(/^[0-9a-f]{64}$/);
  });
});
