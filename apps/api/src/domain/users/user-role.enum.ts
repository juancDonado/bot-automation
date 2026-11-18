/** Portal roles. A platform admin has no tenant; owners and agents have exactly one. */
export enum UserRole {
  PLATFORM_ADMIN = 'PLATFORM_ADMIN',
  TENANT_OWNER = 'TENANT_OWNER',
  TENANT_AGENT = 'TENANT_AGENT',
}
