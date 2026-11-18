import type { TenantAdminRecord, TenantListRecord, TenantPatch } from '../portal/tenant.read-model';

/** Companies as the admin portal manages them. Secret encryption/masking is the adapter's job. */
export interface TenantAdminRepositoryPort {
  /** Every company; `conversationsLast30Days` counts conversations active since `conversationsSince`. */
  list(conversationsSince: Date): Promise<readonly TenantListRecord[]>;
  findDetails(tenantId: string): Promise<TenantAdminRecord | null>;
  create(input: { readonly name: string }): Promise<{ readonly id: string }>;
  update(tenantId: string, patch: TenantPatch): Promise<void>;
}
