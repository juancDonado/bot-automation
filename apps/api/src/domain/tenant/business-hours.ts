import { DomainError } from '../errors/domain.error';

export const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
export type Weekday = (typeof WEEKDAYS)[number];

/** One opening range of a day, as `HH:MM` local times; `to` is exclusive. */
export interface DayHours {
  readonly from: string;
  readonly to: string;
}

/** Each day's range; null = closed that day. */
export type WeeklyHours = Readonly<Record<Weekday, DayHours | null>>;

/** When the team of a company attends. `weekly` null = no schedule: always open. */
export interface BusinessHours {
  /** IANA zone where the hours are read (`America/Bogota`). */
  readonly timeZone: string;
  readonly weekly: WeeklyHours | null;
}

/** What the customer reads when the bot hands off out of hours; `{{apertura}}` = when the team is back. */
export const DEFAULT_OUT_OF_HOURS_MESSAGE =
  '¡Gracias por escribirnos! En este momento nuestro equipo no está disponible. Te responderemos {{apertura}}.';
export const OPENING_PLACEHOLDER = '{{apertura}}';

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const MINUTE_MS = 60_000;
/** Index = `Date.getUTCDay()` of the local date (0 = Sunday). */
const BY_JS_DAY: readonly Weekday[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const SPANISH_DAY: Readonly<Record<Weekday, string>> = {
  mon: 'lunes',
  tue: 'martes',
  wed: 'miércoles',
  thu: 'jueves',
  fri: 'viernes',
  sat: 'sábado',
  sun: 'domingo',
};

/** Throws DomainError `INVALID_BUSINESS_HOURS` when a day has a bad time or closes before it opens. */
export function validateWeeklyHours(weekly: WeeklyHours): void {
  for (const day of WEEKDAYS) {
    const hours = weekly[day];
    if (hours === null) continue;
    if (!TIME.test(hours.from) || !TIME.test(hours.to) || minutesOf(hours.from) >= minutesOf(hours.to)) {
      throw new DomainError('INVALID_BUSINESS_HOURS', `Invalid hours for ${day}: ${hours.from}-${hours.to}.`, { day });
    }
  }
}

/** True while the team attends (always, without a schedule). */
export function isOpenAt(hours: BusinessHours, now: Date): boolean {
  if (hours.weekly === null) return true;
  const local = localParts(now, hours.timeZone);
  const today = hours.weekly[local.weekday];
  return today !== null && local.minutes >= minutesOf(today.from) && local.minutes < minutesOf(today.to);
}

/** Next moment the team opens after `now` (within a week); null when every day is closed. */
export function nextOpening(hours: BusinessHours, now: Date): Date | null {
  if (hours.weekly === null) return null;
  const local = localParts(now, hours.timeZone);
  for (let offset = 0; offset <= 7; offset++) {
    const date = new Date(Date.UTC(local.year, local.month - 1, local.day + offset));
    const day = hours.weekly[BY_JS_DAY[date.getUTCDay()] ?? 'sun'];
    if (day === null) continue;
    const opening = zonedInstant(date, minutesOf(day.from), hours.timeZone);
    if (opening > now) return opening;
  }
  return null;
}

/** `hoy a las 08:00`, `mañana a las 08:00` or `el lunes a las 08:00`, where the company is. */
export function describeOpening(opening: Date, now: Date, timeZone: string): string {
  const at = localParts(opening, timeZone);
  const today = localParts(now, timeZone);
  const days =
    (Date.UTC(at.year, at.month - 1, at.day) - Date.UTC(today.year, today.month - 1, today.day)) /
    (24 * 60 * MINUTE_MS);
  const time = `${pad(Math.floor(at.minutes / 60))}:${pad(at.minutes % 60)}`;
  if (days === 0) return `hoy a las ${time}`;
  if (days === 1) return `mañana a las ${time}`;
  return `el ${SPANISH_DAY[at.weekday]} a las ${time}`;
}

/** The out-of-hours message of the company (or the default one) with the next opening in place. */
export function outOfHoursText(hours: BusinessHours, message: string | null, now: Date): string {
  const opening = nextOpening(hours, now);
  const when = opening === null ? 'pronto' : describeOpening(opening, now, hours.timeZone);
  return (message?.trim() || DEFAULT_OUT_OF_HOURS_MESSAGE).split(OPENING_PLACEHOLDER).join(when);
}

/** True for a zone the runtime knows (`America/Bogota`). */
export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
    return true;
  } catch {
    return false;
  }
}

interface LocalParts {
  readonly year: number;
  readonly month: number;
  readonly day: number;
  readonly weekday: Weekday;
  /** Minutes since local midnight. */
  readonly minutes: number;
}

function localParts(instant: Date, timeZone: string): LocalParts {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(instant);
  const get = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((part) => part.type === type)?.value);
  const year = get('year');
  const month = get('month');
  const day = get('day');
  return {
    year,
    month,
    day,
    weekday: BY_JS_DAY[new Date(Date.UTC(year, month - 1, day)).getUTCDay()] ?? 'sun',
    minutes: get('hour') * 60 + get('minute'),
  };
}

/** UTC instant of `minutes` past local midnight of `date` (a UTC-midnight calendar day) in `timeZone`. */
function zonedInstant(date: Date, minutes: number, timeZone: string): Date {
  const wallClock = date.getTime() + minutes * MINUTE_MS;
  // Two passes: the offset at the guess may differ from the offset at the answer around DST changes.
  let instant = wallClock - offsetMs(wallClock, timeZone);
  instant = wallClock - offsetMs(instant, timeZone);
  return new Date(instant);
}

/** How far `timeZone`'s wall clock is ahead of UTC at `instant`. */
function offsetMs(instant: number, timeZone: string): number {
  const local = localParts(new Date(instant), timeZone);
  const wallClock = Date.UTC(local.year, local.month - 1, local.day) + local.minutes * MINUTE_MS;
  return wallClock - Math.floor(instant / MINUTE_MS) * MINUTE_MS;
}

function minutesOf(time: string): number {
  const [hours = 0, minutes = 0] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}
