import { currentLanguage, i18n } from '@/ui/i18n/i18n';

/** Number and date conventions of the language on screen (Spanish keeps `1.284` and `14/11`). */
function intlLocale(): string {
  return currentLanguage() === 'en' ? 'en-US' : 'es-AR';
}

/** `1.284` (`1,284` in English). */
export function formatNumber(value: number): string {
  return new Intl.NumberFormat(intlLocale()).format(value);
}

/** Avatar text: `Laura Gómez` → `LG`, `Juan` → `JU`; `#` for a phone number, `?` when empty. */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const [first, second] = words;
  if (first === undefined) return '?';
  if (!/\p{L}/u.test(first[0] ?? '')) return '#';
  const letters = second === undefined ? first.slice(0, 2) : `${first[0]}${second[0]}`;
  return letters.toLocaleUpperCase('es');
}

/** `8 s`, `2 min 5 s`. */
export function formatSeconds(seconds: number): string {
  const rounded = Math.round(seconds);
  if (rounded < 60) return `${rounded} s`;
  const rest = rounded % 60;
  return rest === 0 ? `${Math.floor(rounded / 60)} min` : `${Math.floor(rounded / 60)} min ${rest} s`;
}

/** `14/11` for a `YYYY-MM-DD` day. */
export function formatDayLabel(day: string): string {
  const [, month, date] = day.split('-');
  return `${date}/${month}`;
}

const DATE_TIME_OPTIONS: Intl.DateTimeFormatOptions = {
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
};

/** `14/11, 12:22` in the time zone of the browser (for moments, not calendar days). */
export function formatDateTime(date: Date): string {
  return new Intl.DateTimeFormat(intlLocale(), DATE_TIME_OPTIONS).format(date);
}

/** "recién", "hace 3 min", "hace 2 h", "hace 3 días" (Spanish, for timestamps in cards). */
export function formatRelative(date: Date, now: Date): string {
  const seconds = Math.max(0, Math.floor((now.getTime() - date.getTime()) / 1000));
  if (seconds < 60) return i18n.t('time.justNow');
  if (seconds < 3600) return i18n.t('time.minutesAgo', { count: Math.floor(seconds / 60) });
  if (seconds < 86400) return i18n.t('time.hoursAgo', { count: Math.floor(seconds / 3600) });
  return i18n.t('time.daysAgo', { count: Math.floor(seconds / 86400) });
}
