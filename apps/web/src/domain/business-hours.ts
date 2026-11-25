export const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
export type Weekday = (typeof WEEKDAYS)[number];

/** One opening range of a day, as `HH:MM` local times; `to` is exclusive. */
export interface DayHours {
  readonly from: string;
  readonly to: string;
}

/** Each day's range; null = closed that day. */
export type WeeklyHours = Readonly<Record<Weekday, DayHours | null>>;

/** When the team of a company attends (mirror of the API's business hours). */
export interface BusinessHoursSettings {
  /** IANA zone where the hours are read. */
  readonly timeZone: string;
  /** Null = no schedule: always open, no out-of-hours message. */
  readonly weekly: WeeklyHours | null;
  /** Null = the default text. */
  readonly outOfHoursMessage: string | null;
}

export interface BusinessHoursView extends BusinessHoursSettings {
  readonly defaultOutOfHoursMessage: string;
}

export const OPENING_PLACEHOLDER = '{{apertura}}';

/** What turning the schedule on proposes: office hours on weekdays, Saturday morning. */
export const DEFAULT_WEEKLY: WeeklyHours = {
  mon: { from: '08:00', to: '18:00' },
  tue: { from: '08:00', to: '18:00' },
  wed: { from: '08:00', to: '18:00' },
  thu: { from: '08:00', to: '18:00' },
  fri: { from: '08:00', to: '18:00' },
  sat: { from: '09:00', to: '13:00' },
  sun: null,
};

/** Zones the portal offers (Latin America first); the API accepts any IANA zone. */
export const TIME_ZONES = [
  'America/Bogota',
  'America/Mexico_City',
  'America/Lima',
  'America/Guayaquil',
  'America/Panama',
  'America/Caracas',
  'America/Santiago',
  'America/Argentina/Buenos_Aires',
  'America/Sao_Paulo',
  'America/New_York',
  'Europe/Madrid',
] as const;

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Days with a missing or impossible time, or that close before they open. */
export function invalidDays(weekly: WeeklyHours): Weekday[] {
  return WEEKDAYS.filter((day) => {
    const hours = weekly[day];
    return hours !== null && (!TIME.test(hours.from) || !TIME.test(hours.to) || hours.from >= hours.to);
  });
}

/** The message the customer would read, with a sample opening in place (blank = the default one). */
export function previewOutOfHours(message: string, defaultMessage: string, sampleOpening: string): string {
  return (message.trim() || defaultMessage).split(OPENING_PLACEHOLDER).join(sampleOpening);
}

/**
 * Times a day can open or close at, in 24 h: every half hour plus 23:59 (close at the end of the
 * day). A saved `current` time off that grid keeps its place, so editing never loses it.
 */
export function timeOptions(current?: string): string[] {
  const grid = Array.from({ length: 48 }, (_, index) => {
    const minutes = index * 30;
    return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
  });
  grid.push('23:59');
  if (current === undefined || !TIME.test(current) || grid.includes(current)) return grid;
  return [...grid, current].sort();
}
