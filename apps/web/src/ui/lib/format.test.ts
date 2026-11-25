import { i18n } from '@/ui/i18n/i18n';
import { formatMoney, formatRelative, formatUtcDay, initials } from './format';

describe('formatRelative', () => {
  const now = new Date('2026-11-22T12:00:00Z');
  const ago = (seconds: number) => new Date(now.getTime() - seconds * 1000);

  it.each([
    [10, 'recién'],
    [3 * 60, 'hace 3 min'],
    [2 * 3600 + 60, 'hace 2 h'],
    [3 * 86400, 'hace 3 días'],
    [86400, 'hace 1 día'],
  ])('%i seconds ago reads "%s"', (seconds, text) => {
    expect(formatRelative(ago(seconds), now)).toBe(text);
  });
});

describe('initials', () => {
  it('takes the first letter of the first two words, uppercased', () => {
    expect(initials('laura gómez')).toBe('LG');
    expect(initials('Admin local de prueba')).toBe('AL');
  });

  it('uses the first two letters of a single word', () => {
    expect(initials('Juan')).toBe('JU');
  });

  it('falls back for empty names and phone numbers', () => {
    expect(initials('   ')).toBe('?');
    expect(initials('+52 199 3333')).toBe('#');
  });
});

describe('formatUtcDay', () => {
  const lastDay = new Date('2026-12-31T00:00:00Z');

  it('writes the calendar day as dd/mm/yyyy in Spanish', () => {
    expect(formatUtcDay(lastDay)).toBe('31/12/2026');
  });

  it('writes it as mm/dd/yyyy in English', async () => {
    await i18n.changeLanguage('en');
    expect(formatUtcDay(lastDay)).toBe('12/31/2026');
  });
});

describe('formatMoney', () => {
  it('follows Colombian conventions in Spanish', () => {
    expect(formatMoney('49.9', 'USD')).toBe('US$ 49,90');
    expect(formatMoney('150000', 'COP')).toBe('$ 150.000');
  });

  it('follows US conventions in English', async () => {
    await i18n.changeLanguage('en');
    expect(formatMoney('49.9', 'USD')).toBe('$49.90');
    expect(formatMoney('150000', 'COP')).toBe('COP 150,000');
  });

  it('shows an unknown currency code as written', () => {
    expect(formatMoney('10', 'XX')).toBe('XX 10');
  });
});
