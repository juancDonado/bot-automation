import type { BusinessHoursRepositoryPort, BusinessHoursSettings, WeeklyHours } from '../../../domain';
import { TenantNotFoundError } from '../../errors/application.error';
import { ManageBusinessHoursUseCase } from './manage-business-hours.use-case';

const OFFICE = { from: '08:00', to: '18:00' };
const WEEKLY: WeeklyHours = { mon: OFFICE, tue: OFFICE, wed: OFFICE, thu: OFFICE, fri: OFFICE, sat: null, sun: null };
const SAVED: BusinessHoursSettings = { timeZone: 'America/Bogota', weekly: null, outOfHoursMessage: null };

describe('ManageBusinessHoursUseCase', () => {
  let repository: jest.Mocked<BusinessHoursRepositoryPort>;
  let useCase: ManageBusinessHoursUseCase;

  beforeEach(() => {
    repository = { find: jest.fn().mockResolvedValue(SAVED), save: jest.fn().mockResolvedValue(undefined) };
    useCase = new ManageBusinessHoursUseCase(repository);
  });

  it('reads the hours of the company', async () => {
    await expect(useCase.get('tenant_1')).resolves.toEqual(SAVED);
  });

  it('fails for an unknown company', async () => {
    repository.find.mockResolvedValue(null);
    await expect(useCase.get('nope')).rejects.toThrow(TenantNotFoundError);
    await expect(useCase.save('nope', SAVED)).rejects.toThrow(TenantNotFoundError);
  });

  it('saves the schedule, a blank message meaning the default one', async () => {
    const saved = await useCase.save('tenant_1', {
      timeZone: 'America/Bogota',
      weekly: WEEKLY,
      outOfHoursMessage: '   ',
    });

    expect(repository.save).toHaveBeenCalledWith('tenant_1', {
      timeZone: 'America/Bogota',
      weekly: WEEKLY,
      outOfHoursMessage: null,
    });
    expect(saved.outOfHoursMessage).toBeNull();
  });

  it('refuses a time zone the runtime does not know', async () => {
    await expect(useCase.save('tenant_1', { ...SAVED, timeZone: 'Mars/Olympus' })).rejects.toMatchObject({
      code: 'INVALID_TIME_ZONE',
    });
    expect(repository.save).not.toHaveBeenCalled();
  });

  it('refuses a day that closes before it opens', async () => {
    await expect(
      useCase.save('tenant_1', { ...SAVED, weekly: { ...WEEKLY, mon: { from: '18:00', to: '08:00' } } }),
    ).rejects.toMatchObject({ code: 'INVALID_BUSINESS_HOURS', params: { day: 'mon' } });
  });
});
