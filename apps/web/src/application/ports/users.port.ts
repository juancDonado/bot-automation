import type { NewUserInput, PortalUser, UserPatch } from '@/domain/user';

export interface CreatedUser {
  readonly user: PortalUser;
  /** Shown once to the admin; it is never available again. */
  readonly temporaryPassword: string;
}

export interface UsersPort {
  /** Every user, or only those of one company. */
  list(filter: { readonly tenantId?: string }): Promise<PortalUser[]>;
  create(input: NewUserInput): Promise<CreatedUser>;
  update(userId: string, patch: UserPatch): Promise<PortalUser>;
  /** New temporary password; the user's sessions end. */
  resetPassword(userId: string): Promise<string>;
}
