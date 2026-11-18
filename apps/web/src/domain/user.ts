/** Same values as the backend's UserRole. */
export enum Role {
  PLATFORM_ADMIN = 'PLATFORM_ADMIN',
  TENANT_OWNER = 'TENANT_OWNER',
  TENANT_AGENT = 'TENANT_AGENT',
}

/** The signed-in user, as `GET /portal/auth/me` describes them. */
export interface SessionUser {
  readonly id: string;
  readonly email: string;
  readonly name: string;
  readonly role: Role;
  /** Null only for the platform admin. */
  readonly tenantId: string | null;
  readonly mustChangePassword: boolean;
}

export const ROLE_LABEL: Readonly<Record<Role, string>> = {
  [Role.PLATFORM_ADMIN]: 'Administrador',
  [Role.TENANT_OWNER]: 'Dueño',
  [Role.TENANT_AGENT]: 'Agente',
};

/** What each role can do, as the admin reads it when choosing one. */
export const ROLE_DESCRIPTION: Readonly<Record<Role, string>> = {
  [Role.TENANT_OWNER]: 'Dueño — configura canales, ve mensajes y métricas',
  [Role.TENANT_AGENT]: 'Agente — ve mensajes y métricas',
  [Role.PLATFORM_ADMIN]: 'Administrador',
};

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
