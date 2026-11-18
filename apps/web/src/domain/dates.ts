const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Subscription and payment dates are calendar days stored at UTC midnight, so
 * they are shown and computed in UTC: the day never shifts with the browser's zone.
 */
const UTC_DAY = new Intl.DateTimeFormat('es-AR', {
  timeZone: 'UTC',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

/** `31/12/2026` for a UTC calendar day. */
export function formatUtcDay(date: Date): string {
  return UTC_DAY.format(date);
}

export function startOfUtcDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

export function addUtcDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

/** Same day next month, or that month's last day when it is shorter (Jan 31 → Feb 28). */
export function addUtcMonth(date: Date): Date {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + 1;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month, Math.min(date.getUTCDate(), lastDay)));
}

/** `YYYY-MM-DD` of a UTC calendar day (for date inputs and API queries). */
export function toIsoDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** UTC midnight of a `YYYY-MM-DD` day; null when it is not a real date. */
export function fromIsoDay(day: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const date = new Date(`${day}T00:00:00Z`);
  return Number.isNaN(date.getTime()) || toIsoDay(date) !== day ? null : date;
}

/**
 * Today as a calendar day where the person is (`timeZone`), expressed as UTC
 * midnight like stored days. At 21:30 in Buenos Aires it is still "today", even
 * though in UTC it is already tomorrow.
 */
export function todayIn(now: Date, timeZone: string): Date {
  // en-CA formats dates as YYYY-MM-DD.
  const day = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(
    now,
  );
  return new Date(`${day}T00:00:00Z`);
}
