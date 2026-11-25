import { DomainError } from '../errors/domain.error';
import { UserRole } from './user-role.enum';

/** Languages the portal is translated to. */
export const PORTAL_LOCALES = ['es', 'en'] as const;
export type PortalLocale = (typeof PORTAL_LOCALES)[number];

export function isPortalLocale(value: unknown): value is PortalLocale {
  return PORTAL_LOCALES.includes(value as PortalLocale);
}

/** Emails are compared case- and whitespace-insensitively everywhere. */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export interface UserProps {
  readonly id: string;
  readonly email: string;
  readonly name: string;
  readonly passwordHash: string;
  readonly role: UserRole;
  /** Null only for PLATFORM_ADMIN. */
  readonly tenantId: string | null;
  readonly isActive: boolean;
  readonly mustChangePassword: boolean;
  /** Bumped to invalidate every session issued before (password reset, role change, deactivation). */
  readonly sessionVersion: number;
  readonly lastLoginAt: Date | null;
  /** Portal language the user chose; null = follow the browser. */
  readonly locale: PortalLocale | null;
  /** On shift: automatic assignment may give them conversations. Absent = not available. */
  readonly isAvailable?: boolean;
  readonly createdAt: Date;
}

/** A person who signs in to the admin portal. */
export class User {
  private constructor(private readonly props: UserProps) {}

  static create(props: UserProps): User {
    const email = normalizeEmail(props.email);
    if (!email.includes('@')) {
      throw new DomainError('INVALID_INPUT', 'User email must be a valid address.');
    }
    if (!props.name.trim()) {
      throw new DomainError('INVALID_INPUT', 'User name must not be empty.');
    }
    if (props.role === UserRole.PLATFORM_ADMIN && props.tenantId !== null) {
      throw new DomainError('INVALID_INPUT', 'A platform admin must not belong to a tenant.');
    }
    if (props.role !== UserRole.PLATFORM_ADMIN && !props.tenantId) {
      throw new DomainError('INVALID_INPUT', 'A tenant owner or agent must belong to a tenant.');
    }
    return new User({ ...props, email, name: props.name.trim() });
  }

  get id(): string {
    return this.props.id;
  }

  get email(): string {
    return this.props.email;
  }

  get name(): string {
    return this.props.name;
  }

  get passwordHash(): string {
    return this.props.passwordHash;
  }

  get role(): UserRole {
    return this.props.role;
  }

  get tenantId(): string | null {
    return this.props.tenantId;
  }

  get isActive(): boolean {
    return this.props.isActive;
  }

  get mustChangePassword(): boolean {
    return this.props.mustChangePassword;
  }

  get sessionVersion(): number {
    return this.props.sessionVersion;
  }

  get lastLoginAt(): Date | null {
    return this.props.lastLoginAt;
  }

  get isAvailable(): boolean {
    return this.props.isAvailable ?? false;
  }

  get locale(): PortalLocale | null {
    return this.props.locale;
  }

  get createdAt(): Date {
    return this.props.createdAt;
  }

  get isPlatformAdmin(): boolean {
    return this.props.role === UserRole.PLATFORM_ADMIN;
  }

  /** True when the user is a member of the tenant (never for platform admins). */
  belongsTo(tenantId: string): boolean {
    return this.props.tenantId !== null && this.props.tenantId === tenantId;
  }

  /** Copy with some props replaced, re-validated. */
  with(changes: Partial<Omit<UserProps, 'id' | 'createdAt'>>): User {
    return User.create({ ...this.props, ...changes });
  }
}
