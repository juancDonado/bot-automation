import { toWeeklyHours } from './business-hours.mapper';

describe('toWeeklyHours', () => {
  it('reads every day, a missing one being closed', () => {
    expect(toWeeklyHours({ mon: { from: '08:00', to: '18:00' }, sun: null })).toEqual({
      mon: { from: '08:00', to: '18:00' },
      tue: null,
      wed: null,
      thu: null,
      fri: null,
      sat: null,
      sun: null,
    });
  });

  it.each([null, 'x', { mon: { from: 8 } }])('treats %p as no schedule', (value) => {
    expect(toWeeklyHours(value)).toBeNull();
  });
});
