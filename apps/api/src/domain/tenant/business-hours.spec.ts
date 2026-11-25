import {
  type BusinessHours,
  DEFAULT_OUT_OF_HOURS_MESSAGE,
  describeOpening,
  isOpenAt,
  nextOpening,
  outOfHoursText,
  validateWeeklyHours,
  type WeeklyHours,
} from './business-hours';

const OFFICE = { from: '08:00', to: '18:00' };
const WEEKDAYS: WeeklyHours = {
  mon: OFFICE,
  tue: OFFICE,
  wed: OFFICE,
  thu: OFFICE,
  fri: OFFICE,
  sat: { from: '09:00', to: '13:00' },
  sun: null,
};
// Bogotá is UTC-5 all year: 08:00 there is 13:00Z.
const BOGOTA: BusinessHours = { timeZone: 'America/Bogota', weekly: WEEKDAYS };
// 2026-11-23 is a Monday.
const at = (iso: string) => new Date(iso);

describe('isOpenAt', () => {
  it('is always open without a weekly schedule', () => {
    expect(isOpenAt({ timeZone: 'America/Bogota', weekly: null }, at('2026-11-23T07:00:00Z'))).toBe(true);
  });

  it.each([
    ['Monday 09:00', '2026-11-23T14:00:00Z', true],
    ['Monday 08:00 sharp', '2026-11-23T13:00:00Z', true],
    ['Monday 07:59', '2026-11-23T12:59:00Z', false],
    ['Monday 18:00 sharp (closing is exclusive)', '2026-11-23T23:00:00Z', false],
    ['Saturday 12:00', '2026-11-28T17:00:00Z', true],
    ['Sunday 12:00', '2026-11-29T17:00:00Z', false],
  ])('reads the hours where the company is: %s', (_label, iso, open) => {
    expect(isOpenAt(BOGOTA, at(iso))).toBe(open);
  });
});

describe('nextOpening', () => {
  it('is later the same day before opening', () => {
    expect(nextOpening(BOGOTA, at('2026-11-23T11:00:00Z'))).toEqual(at('2026-11-23T13:00:00Z'));
  });

  it('is the next working day after closing', () => {
    expect(nextOpening(BOGOTA, at('2026-11-23T23:30:00Z'))).toEqual(at('2026-11-24T13:00:00Z'));
  });

  it('skips the closed days', () => {
    // Saturday 14:00 → Monday 08:00.
    expect(nextOpening(BOGOTA, at('2026-11-28T19:00:00Z'))).toEqual(at('2026-11-30T13:00:00Z'));
  });

  it('is null when every day is closed', () => {
    const closed = Object.fromEntries(Object.keys(WEEKDAYS).map((day) => [day, null])) as unknown as WeeklyHours;
    expect(nextOpening({ timeZone: 'America/Bogota', weekly: closed }, at('2026-11-23T14:00:00Z'))).toBeNull();
  });
});

describe('describeOpening', () => {
  const now = at('2026-11-23T23:30:00Z'); // Monday 18:30 in Bogotá

  it.each([
    ['today', '2026-11-24T04:00:00Z', 'hoy a las 23:00'],
    ['tomorrow', '2026-11-24T13:00:00Z', 'mañana a las 08:00'],
    ['another day this week', '2026-11-28T14:00:00Z', 'el sábado a las 09:00'],
  ])('says when the team is back: %s', (_label, opening, text) => {
    expect(describeOpening(at(opening), now, 'America/Bogota')).toBe(text);
  });
});

describe('outOfHoursText', () => {
  it('puts the next opening in the message of the company', () => {
    expect(outOfHoursText(BOGOTA, 'Volvemos {{apertura}}.', at('2026-11-23T23:30:00Z'))).toBe(
      'Volvemos mañana a las 08:00.',
    );
  });

  it('uses the default message when the company wrote none', () => {
    expect(outOfHoursText(BOGOTA, null, at('2026-11-23T23:30:00Z'))).toBe(
      DEFAULT_OUT_OF_HOURS_MESSAGE.replace('{{apertura}}', 'mañana a las 08:00'),
    );
  });

  it('drops the placeholder sentence when the team never opens', () => {
    const closed = Object.fromEntries(Object.keys(WEEKDAYS).map((day) => [day, null])) as unknown as WeeklyHours;
    expect(
      outOfHoursText(
        { timeZone: 'America/Bogota', weekly: closed },
        'Volvemos {{apertura}}.',
        at('2026-11-23T23:30:00Z'),
      ),
    ).toBe('Volvemos pronto.');
  });
});

describe('validateWeeklyHours', () => {
  it('accepts a valid schedule', () => {
    expect(() => validateWeeklyHours(WEEKDAYS)).not.toThrow();
  });

  it.each([
    ['closing before opening', { ...WEEKDAYS, mon: { from: '18:00', to: '08:00' } }],
    ['an impossible time', { ...WEEKDAYS, tue: { from: '08:00', to: '25:00' } }],
    ['a badly written time', { ...WEEKDAYS, wed: { from: '8', to: '18:00' } }],
  ])('refuses %s', (_label, weekly) => {
    let caught: unknown = null;
    try {
      validateWeeklyHours(weekly);
    } catch (error) {
      caught = error;
    }
    expect(caught).toMatchObject({ code: 'INVALID_BUSINESS_HOURS' });
  });
});
