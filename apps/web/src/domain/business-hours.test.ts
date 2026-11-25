import { DEFAULT_WEEKLY, invalidDays, previewOutOfHours, timeOptions, type WeeklyHours } from './business-hours';

describe('invalidDays', () => {
  it('accepts the default schedule', () => {
    expect(invalidDays(DEFAULT_WEEKLY)).toEqual([]);
  });

  it('lists the days that close before they open or lack a time', () => {
    const weekly: WeeklyHours = {
      ...DEFAULT_WEEKLY,
      mon: { from: '18:00', to: '08:00' },
      tue: { from: '', to: '18:00' },
      wed: { from: '08:00', to: '08:00' },
    };

    expect(invalidDays(weekly)).toEqual(['mon', 'tue', 'wed']);
  });
});

describe('previewOutOfHours', () => {
  it('puts a sample opening in the message, or in the default one when it is blank', () => {
    expect(previewOutOfHours('Volvemos {{apertura}}.', 'Default {{apertura}}', 'mañana a las 08:00')).toBe(
      'Volvemos mañana a las 08:00.',
    );
    expect(previewOutOfHours('  ', 'Default {{apertura}}', 'mañana a las 08:00')).toBe('Default mañana a las 08:00');
  });
});

describe('timeOptions', () => {
  it('offers every half hour of the day in 24 h, and 23:59 to close at the end of it', () => {
    const options = timeOptions();

    expect(options.slice(0, 3)).toEqual(['00:00', '00:30', '01:00']);
    expect(options.slice(-2)).toEqual(['23:30', '23:59']);
    expect(options).toHaveLength(49);
  });

  it('keeps a saved time that is not on the half hour, in its place', () => {
    const options = timeOptions('08:15');

    expect(options.slice(16, 19)).toEqual(['08:00', '08:15', '08:30']);
  });
});
