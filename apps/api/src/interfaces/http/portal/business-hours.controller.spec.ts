import { BadRequestException } from '@nestjs/common';
import type { ManageBusinessHoursUseCase } from '../../../application';
import { DEFAULT_OUT_OF_HOURS_MESSAGE } from '../../../domain';
import { BusinessHoursController } from './business-hours.controller';

const OFFICE = { from: '08:00', to: '18:00' };
const WEEKLY = { mon: OFFICE, tue: OFFICE, wed: OFFICE, thu: OFFICE, fri: OFFICE, sat: null, sun: null };
const SETTINGS = { timeZone: 'America/Bogota', weekly: WEEKLY, outOfHoursMessage: null };

describe('BusinessHoursController', () => {
  let hours: { get: jest.Mock; save: jest.Mock };
  let controller: BusinessHoursController;

  beforeEach(() => {
    hours = { get: jest.fn().mockResolvedValue(SETTINGS), save: jest.fn().mockResolvedValue(SETTINGS) };
    controller = new BusinessHoursController(hours as unknown as ManageBusinessHoursUseCase);
  });

  it('serves the hours with the default message, for the placeholder and the preview', async () => {
    await expect(controller.get('tenant_1')).resolves.toEqual({
      businessHours: { ...SETTINGS, defaultOutOfHoursMessage: DEFAULT_OUT_OF_HOURS_MESSAGE },
    });
  });

  it('saves the hours as sent', async () => {
    await controller.save('tenant_1', SETTINGS);

    expect(hours.save).toHaveBeenCalledWith('tenant_1', SETTINGS);
  });

  it.each([
    ['a missing day', { ...SETTINGS, weekly: { mon: OFFICE } }],
    ['an extra field', { ...SETTINGS, holidays: [] }],
    ['a message too long', { ...SETTINGS, outOfHoursMessage: 'x'.repeat(1001) }],
  ])('rejects %s', async (_label, body) => {
    await expect(controller.save('tenant_1', body)).rejects.toThrow(BadRequestException);
    expect(hours.save).not.toHaveBeenCalled();
  });
});
