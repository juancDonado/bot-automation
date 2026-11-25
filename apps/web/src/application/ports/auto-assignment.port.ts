import type { AutoAssignmentSettings } from '@/domain/auto-assignment';

/** Automatic assignment of conversations the bot hands off (owners and the platform admin). */
export interface AutoAssignmentPort {
  get(tenantId: string): Promise<AutoAssignmentSettings>;
  setEnabled(tenantId: string, enabled: boolean): Promise<AutoAssignmentSettings>;
}
