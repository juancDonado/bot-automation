import type { Language, SessionUser } from '@/domain/user';

export interface AuthPort {
  /** The signed-in user, or null when there is no valid session. */
  me(): Promise<SessionUser | null>;
  login(email: string, password: string): Promise<SessionUser>;
  logout(): Promise<void>;
  changePassword(currentPassword: string, newPassword: string): Promise<SessionUser>;
  /** Saves the portal language on the user (null = follow the browser). */
  setLanguage(language: Language | null): Promise<SessionUser>;
  /** Marks the signed-in user on shift (or not): automatic assignment only picks available members. */
  setAvailability(isAvailable: boolean): Promise<SessionUser>;
}
