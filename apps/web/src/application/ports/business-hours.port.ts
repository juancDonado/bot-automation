import type { BusinessHoursSettings, BusinessHoursView } from '@/domain/business-hours';

/** When the team of a company attends (owners and the platform admin). */
export interface BusinessHoursPort {
  get(tenantId: string): Promise<BusinessHoursView>;
  save(tenantId: string, settings: BusinessHoursSettings): Promise<BusinessHoursView>;
}
