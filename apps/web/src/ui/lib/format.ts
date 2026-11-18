const NUMBER = new Intl.NumberFormat('es-AR');

/** `1.284` */
export function formatNumber(value: number): string {
  return NUMBER.format(value);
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

const DATE_TIME = new Intl.DateTimeFormat('es-AR', {
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

/** `14/11, 12:22` in the time zone of the browser (for moments, not calendar days). */
export function formatDateTime(date: Date): string {
  return DATE_TIME.format(date);
}
