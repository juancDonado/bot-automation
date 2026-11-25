import { BadRequestException } from '@nestjs/common';
import type { MetricsPeriod } from '../../../domain';
import { errorBody } from './error-body';

export const MAX_METRICS_RANGE_DAYS = 366;
const DAY_MS = 24 * 60 * 60 * 1000;
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Milliseconds since epoch of a valid YYYY-MM-DD calendar date at UTC midnight, or null. */
function utcMidnight(day: string): number | null {
  const match = DATE_PATTERN.exec(day);
  if (!match) return null;
  const [year, month, date] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const ms = Date.UTC(year, month - 1, date);
  const check = new Date(ms);
  return check.getUTCMonth() === month - 1 && check.getUTCDate() === date ? ms : null;
}

function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** Offset (ms) of `tz` from UTC at the given instant: local wall time − UTC. */
function zoneOffsetMs(instant: number, tz: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(new Date(instant));
  const get = (type: string): number => Number(parts.find((part) => part.type === type)?.value);
  const wallClockAsUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  return wallClockAsUtc - Math.floor(instant / 1000) * 1000;
}

/** UTC instant at which the calendar day `day` (YYYY-MM-DD) starts in `tz`. */
export function zonedDayStart(day: string, tz: string): Date {
  const midnight = utcMidnight(day);
  if (midnight === null) {
    throw invalidPeriod(`"${day}" is not a valid YYYY-MM-DD date.`);
  }
  // Two passes: the offset at the guess may differ from the offset at the answer around DST changes.
  let instant = midnight - zoneOffsetMs(midnight, tz);
  instant = midnight - zoneOffsetMs(instant, tz);
  return new Date(instant);
}

/** Every calendar day from `from` to `to`, both inclusive (YYYY-MM-DD). */
export function calendarDays(from: string, to: string): string[] {
  const start = utcMidnight(from);
  const end = utcMidnight(to);
  if (start === null || end === null) return [];
  const days: string[] = [];
  for (let ms = start; ms <= end; ms += DAY_MS) {
    days.push(new Date(ms).toISOString().slice(0, 10));
  }
  return days;
}

/** Inclusive local days `from`..`to` in `tz` → [from, to) UTC period. 400 on any invalid input. */
export function parseMetricsPeriod(input: { from: string; to: string; tz: string }): MetricsPeriod {
  if (!isValidTimeZone(input.tz)) {
    throw invalidPeriod(`"${input.tz}" is not a valid IANA time zone.`);
  }
  const fromDay = utcMidnight(input.from);
  const toDay = utcMidnight(input.to);
  if (fromDay === null || toDay === null) {
    throw invalidPeriod('"from" and "to" must be valid YYYY-MM-DD dates.');
  }
  if (fromDay > toDay) {
    throw invalidPeriod('"from" must not be after "to".');
  }
  if ((toDay - fromDay) / DAY_MS + 1 > MAX_METRICS_RANGE_DAYS) {
    throw invalidPeriod(`The period can span at most ${MAX_METRICS_RANGE_DAYS} days.`);
  }
  const dayAfterTo = new Date(toDay + DAY_MS).toISOString().slice(0, 10);
  return { from: zonedDayStart(input.from, input.tz), to: zonedDayStart(dayAfterTo, input.tz), tz: input.tz };
}

function invalidPeriod(message: string): BadRequestException {
  return new BadRequestException(errorBody('INVALID_PERIOD', message));
}
