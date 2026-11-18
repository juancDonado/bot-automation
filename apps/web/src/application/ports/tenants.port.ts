import type { TenantListItem, TenantPatch, TenantView } from '@/domain/tenant';

export interface TenantsPort {
  /** Every company (platform admin only). */
  list(): Promise<TenantListItem[]>;
  /** One company as the signed-in user may see it. */
  get(tenantId: string): Promise<TenantView>;
  create(name: string): Promise<TenantView>;
  update(tenantId: string, patch: TenantPatch): Promise<TenantView>;
}
