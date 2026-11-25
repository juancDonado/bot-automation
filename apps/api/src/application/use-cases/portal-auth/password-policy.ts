import { WeakPasswordError } from '../../errors/portal.errors';

export const MIN_PASSWORD_LENGTH = 12;

/** Throws WeakPasswordError when a password a person chose is too short. */
export function assertStrongPassword(password: string): void {
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new WeakPasswordError('PASSWORD_TOO_SHORT', { minimum: MIN_PASSWORD_LENGTH });
  }
}
