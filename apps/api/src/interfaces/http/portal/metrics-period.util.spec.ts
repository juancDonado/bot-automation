import { BadRequestException } from '@nestjs/common';
import { calendarDays, parseMetricsPeriod, zonedDayStart } from './metrics-period.util';

describe('zonedDayStart', () => {
  it('converts a local day start to UTC', () => {
    expect(zonedDayStart('2026-11-01', 'America/Mexico_City')).toEqual(new Date('2026-11-01T06:00:00Z'));
    expect(zonedDayStart('2026-11-01', 'UTC')).toEqual(new Date('2026-11-01T00:00:00Z'));
    expect(zonedDayStart('2026-11-01', 'Asia/Tokyo')).toEqual(new Date('2026-10-31T15:00:00Z'));
  });

  it('handles a DST change (New York, 2026-11-01 is the fall-back day)', () => {
    expect(zonedDayStart('2026-11-01', 'America/New_York')).toEqual(new Date('2026-11-01T04:00:00Z'));
    expect(zonedDayStart('2026-11-02', 'America/New_York')).toEqual(new Date('2026-11-02T05:00:00Z'));
  });
});

describe('parseMetricsPeriod', () => {
  it('turns inclusive local days into a [from, to) UTC period', () => {
    expect(parseMetricsPeriod({ from: '2026-11-01', to: '2026-11-01', tz: 'America/Mexico_City' })).toEqual({
      from: new Date('2026-11-01T06:00:00Z'),
      to: new Date('2026-11-02T06:00:00Z'),
      tz: 'America/Mexico_City',
    });
  });

  it('rejects an unknown time zone', () => {
    expect(() => parseMetricsPeriod({ from: '2026-11-01', to: '2026-11-02', tz: 'Mars/Base' })).toThrow(
      BadRequestException,
    );
  });

  it('rejects from after to', () => {
    expect(() => parseMetricsPeriod({ from: '2026-11-05', to: '2026-11-01', tz: 'UTC' })).toThrow(BadRequestException);
  });

  it('rejects a range longer than 366 days', () => {
    expect(() => parseMetricsPeriod({ from: '2025-01-01', to: '2026-01-02', tz: 'UTC' })).toThrow(BadRequestException);
    expect(parseMetricsPeriod({ from: '2025-01-01', to: '2026-01-01', tz: 'UTC' }).tz).toBe('UTC');
  });

  it('rejects malformed or impossible dates', () => {
    expect(() => parseMetricsPeriod({ from: '2026-13-01', to: '2026-13-02', tz: 'UTC' })).toThrow(BadRequestException);
    expect(() => parseMetricsPeriod({ from: 'yesterday', to: '2026-11-02', tz: 'UTC' })).toThrow(BadRequestException);
  });
});

describe('calendarDays', () => {
  it('lists every day between two dates, inclusive', () => {
    expect(calendarDays('2026-10-30', '2026-11-02')).toEqual(['2026-10-30', '2026-10-31', '2026-11-01', '2026-11-02']);
  });
});
