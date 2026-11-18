import { percentChange } from './metrics';
import { formatMoney, isMoney } from './money';
import { lastDays } from './period';

describe('lastDays', () => {
  it('ends today in the given time zone, not in UTC', () => {
    // 02:00 UTC on the 15th is still the 14th in Bogotá (UTC-5).
    expect(lastDays(30, new Date('2026-11-15T02:00:00Z'), 'America/Bogota')).toEqual({
      from: '2026-10-16',
      to: '2026-11-14',
      tz: 'America/Bogota',
    });
  });

  it('a 1-day period is just today', () => {
    expect(lastDays(1, new Date('2026-03-01T12:00:00Z'), 'UTC')).toEqual({
      from: '2026-03-01',
      to: '2026-03-01',
      tz: 'UTC',
    });
  });

  it('crosses month and year boundaries', () => {
    expect(lastDays(7, new Date('2027-01-03T12:00:00Z'), 'UTC').from).toBe('2026-12-28');
  });
});

describe('percentChange', () => {
  it('is the rounded variation against the previous period', () => {
    expect(percentChange(12, 10)).toBe(20);
    expect(percentChange(5, 10)).toBe(-50);
    expect(percentChange(10, 3)).toBe(233);
  });

  it('is unknown when there was nothing before', () => {
    expect(percentChange(5, 0)).toBeNull();
  });
});

describe('money', () => {
  it.each(['49.90', '0', '10', '12345678.5'])('accepts %s', (value) => {
    expect(isMoney(value)).toBe(true);
  });

  it.each(['', '-1', '49.999', '1,50', 'abc', '123456789'])('rejects %s', (value) => {
    expect(isMoney(value)).toBe(false);
  });

  it('formats an amount with its currency', () => {
    const formatted = formatMoney('49.90', 'USD');

    expect(formatted).toContain('49,90');
    expect(formatted).toContain('US$');
  });
});
