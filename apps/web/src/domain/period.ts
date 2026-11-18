import { addUtcDays, toIsoDay } from './dates';

/** A metrics period as the API takes it: whole days (`YYYY-MM-DD`) in an IANA time zone. */
export interface MetricsPeriodInput {
  readonly from: string;
  readonly to: string;
  readonly tz: string;
}

/** `YYYY-MM-DD` of the instant `now` as seen in `tz`. */
function dayInZone(now: Date, tz: string): string {
  // en-CA formats dates as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(
    now,
  );
}

/** The last `days` days ending today in `tz` (today included). */
export function lastDays(days: number, now: Date, tz: string): MetricsPeriodInput {
  const to = dayInZone(now, tz);
  const from = toIsoDay(addUtcDays(new Date(`${to}T00:00:00Z`), -(days - 1)));
  return { from, to, tz };
}

export function browserTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}
