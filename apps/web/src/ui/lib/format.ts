import { currentLanguage, i18n } from '@/ui/i18n/i18n';

/** Number and date conventions of the language on screen (Spanish follows Colombia: `1.284`, `14/11`). */
function intlLocale(): string {
  return currentLanguage() === 'en' ? 'en-US' : 'es-CO';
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

/**
 * `31/12/2026` (`12/31/2026` in English). Subscription and payment dates are calendar days stored
 * at UTC midnight, so they are shown in UTC: the day never shifts with the browser's zone.
 */
export function formatUtcDay(date: Date): string {
  return new Intl.DateTimeFormat(intlLocale(), {
    timeZone: 'UTC',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
}

/** `US$ 49,90` (`$49.90` in English) for a decimal string amount. Only for display. */
export function formatMoney(amount: string, currency: string): string {
  try {
    return new Intl.NumberFormat(intlLocale(), { style: 'currency', currency }).format(Number(amount));
  } catch {
    // Unknown currency code: show it as written rather than fail the screen.
    return `${currency} ${amount}`;
  }
}

/** A deal value in Colombian pesos, cents only when there are some: `$ 1.200.000`, `$ 49,50`. */
export function formatDealValue(amount: string): string {
  return new Intl.NumberFormat(intlLocale(), {
    style: 'currency',
    currency: 'COP',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(Number(amount));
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

/** `14/11/2026` in the browser's zone (a moment, unlike `formatUtcDay`'s calendar days). */
export function formatDate(date: Date): string {
  return new Intl.DateTimeFormat(intlLocale(), { day: '2-digit', month: '2-digit', year: 'numeric' }).format(date);
}

/** "recién", "hace 3 min", "hace 2 h", "hace 3 días" (Spanish, for timestamps in cards). */
export function formatRelative(date: Date, now: Date): string {
  const seconds = Math.max(0, Math.floor((now.getTime() - date.getTime()) / 1000));
  if (seconds < 60) return i18n.t('time.justNow');
  if (seconds < 3600) return i18n.t('time.minutesAgo', { count: Math.floor(seconds / 60) });
  if (seconds < 86400) return i18n.t('time.hoursAgo', { count: Math.floor(seconds / 3600) });
  return i18n.t('time.daysAgo', { count: Math.floor(seconds / 86400) });
}
