/** Same values as the backend's UserRole. */
export enum Role {
  PLATFORM_ADMIN = 'PLATFORM_ADMIN',
  TENANT_OWNER = 'TENANT_OWNER',
  TENANT_AGENT = 'TENANT_AGENT',
}

/** Languages the portal speaks (same values as the backend's PORTAL_LOCALES). */
export const LANGUAGES = ['es', 'en'] as const;
export type Language = (typeof LANGUAGES)[number];

/** The signed-in user, as `GET /portal/auth/me` describes them. */
export interface SessionUser {
  readonly id: string;
  readonly email: string;
  readonly name: string;
  readonly role: Role;
  /** Null only for the platform admin. */
  readonly tenantId: string | null;
  readonly mustChangePassword: boolean;
  /** The portal language they chose; null = follow the browser. */
  readonly locale: Language | null;
  /** On shift: automatic assignment may give them conversations. */
  readonly isAvailable: boolean;
}

/** A portal user as the platform admin manages them. */
export interface PortalUser {
  readonly id: string;
  readonly email: string;
  readonly name: string;
  readonly role: Role;
  /** Null only for platform admins. */
  readonly tenantId: string | null;
  readonly tenantName: string | null;
  readonly isActive: boolean;
  /** Still on the temporary password. */
  readonly mustChangePassword: boolean;
  readonly lastLoginAt: Date | null;
}

export interface NewUserInput {
  readonly email: string;
  readonly name: string;
  readonly role: Role;
  readonly tenantId: string | null;
}

export interface UserPatch {
  readonly name?: string;
  readonly role?: Role;
  readonly tenantId?: string | null;
  readonly isActive?: boolean;
}

/** Owners and agents belong to one company; the platform admin to none. */
export function needsCompany(role: Role): boolean {
  return role !== Role.PLATFORM_ADMIN;
}
