/** Random secrets the system hands out (never chosen by a person). */
export interface CredentialGeneratorPort {
  /** One-time password for a new or reset user: 16 base62 characters. */
  temporaryPassword(): string;
  /** Token Meta echoes back when subscribing a webhook: 32 random bytes, hex. */
  verifyToken(): string;
}
