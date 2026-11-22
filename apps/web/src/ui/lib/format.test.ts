import { formatRelative, initials } from './format';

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
