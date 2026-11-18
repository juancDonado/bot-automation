export interface PasswordHasherPort {
  hash(plain: string): Promise<string>;
  /** False for a wrong password or a malformed hash; never throws for either. */
  verify(hash: string, plain: string): Promise<boolean>;
}
