import type { User, UserRole } from '../../../domain';

/** What the portal learns about the signed-in user. Never includes the password hash. */
export interface SessionView {
  readonly id: string;
  readonly email: string;
  readonly name: string;
  readonly role: UserRole;
  readonly tenantId: string | null;
  readonly mustChangePassword: boolean;
}

export function toSessionView(user: User): SessionView {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    tenantId: user.tenantId,
    mustChangePassword: user.mustChangePassword,
  };
}
