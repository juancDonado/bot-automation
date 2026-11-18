import { Argon2PasswordHasher } from './argon2-password-hasher';

describe('Argon2PasswordHasher', () => {
  const hasher = new Argon2PasswordHasher();

  it('produces an argon2id hash that verifies the same password', async () => {
    const hash = await hasher.hash('s3cret-pass');

    expect(hash.startsWith('$argon2id$')).toBe(true);
    await expect(hasher.verify(hash, 's3cret-pass')).resolves.toBe(true);
  });

  it('rejects a different password', async () => {
    const hash = await hasher.hash('s3cret-pass');

    await expect(hasher.verify(hash, 'other-pass')).resolves.toBe(false);
  });

  it('answers false for a malformed hash instead of throwing', async () => {
    await expect(hasher.verify('not-a-hash', 'whatever')).resolves.toBe(false);
  });
});
