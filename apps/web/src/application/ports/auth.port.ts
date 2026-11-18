import type { SessionUser } from '@/domain/user';

export interface AuthPort {
  /** The signed-in user, or null when there is no valid session. */
  me(): Promise<SessionUser | null>;
  login(email: string, password: string): Promise<SessionUser>;
  logout(): Promise<void>;
  changePassword(currentPassword: string, newPassword: string): Promise<SessionUser>;
}
