import { WEEKDAYS, type DayHours, type WeeklyHours } from '../../../domain';

/**
 * The `businessHours` JSON column as domain hours; null for a missing or malformed value
 * (no schedule = always open, never a broken inbound job).
 */
export function toWeeklyHours(value: unknown): WeeklyHours | null {
  if (typeof value !== 'object' || value === null) return null;
  const record = value as Record<string, unknown>;
  const weekly: Partial<Record<(typeof WEEKDAYS)[number], DayHours | null>> = {};
  for (const day of WEEKDAYS) {
    const hours = record[day];
    if (hours === null || hours === undefined) {
      weekly[day] = null;
      continue;
    }
    const { from, to } = hours as Record<string, unknown>;
    if (typeof from !== 'string' || typeof to !== 'string') return null;
    weekly[day] = { from, to };
  }
  return weekly as WeeklyHours;
}
