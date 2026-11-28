/** Tabs of the Dashboard: customer service (bot and team) and sales (pipeline). */
const DASHBOARD_TABS = ['service', 'sales'] as const;
export type DashboardTab = (typeof DASHBOARD_TABS)[number];
/** The open tab lives in the address (`?tab=sales`); service is the default and is left out. */
export interface DashboardSearch {
  tab?: Exclude<DashboardTab, 'service'>;
}

export function isDashboardTab(value: unknown): value is DashboardTab {
  return DASHBOARD_TABS.includes(value as DashboardTab);
}
