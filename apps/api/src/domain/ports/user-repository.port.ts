import type { User, UserProps } from '../users/user.entity';

/** A user before it has an id, session state or login history. */
export type NewUser = Omit<UserProps, 'id' | 'createdAt' | 'sessionVersion' | 'lastLoginAt' | 'locale'>;

export interface UserRepositoryPort {
  findById(id: string): Promise<User | null>;
  /** `email` must already be normalized. */
  findByEmail(email: string): Promise<User | null>;
  list(filter: { readonly tenantId?: string }): Promise<readonly User[]>;
  /** Throws EmailAlreadyInUseError when the email is taken. */
  create(user: NewUser): Promise<User>;
  /**
   * Writes the user only if its stored sessionVersion is still `expectedSessionVersion`
   * (the one read before the change); otherwise throws UserChangedConcurrentlyError, so two
   * concurrent edits (admin reset vs. password change) never silently undo each other.
   */
  save(user: User, expectedSessionVersion: number): Promise<void>;
  /** Sets only lastLoginAt: a login never rewrites the rest of the row. */
  recordLogin(userId: string, at: Date): Promise<void>;
  countPlatformAdmins(): Promise<number>;
}
