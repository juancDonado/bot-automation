import { Inject, Injectable } from '@nestjs/common';
import {
  type BusinessHoursRepositoryPort,
  type BusinessHoursSettings,
  DomainError,
  isValidTimeZone,
  validateWeeklyHours,
} from '../../../domain';
import { TenantNotFoundError } from '../../errors/application.error';
import { BUSINESS_HOURS_REPOSITORY_PORT } from '../../ports/injection-tokens';

/** When the team of a company attends, and what the bot says on a hand-off out of those hours. */
@Injectable()
export class ManageBusinessHoursUseCase {
  constructor(@Inject(BUSINESS_HOURS_REPOSITORY_PORT) private readonly hours: BusinessHoursRepositoryPort) {}

  async get(tenantId: string): Promise<BusinessHoursSettings> {
    const settings = await this.hours.find(tenantId);
    if (!settings) throw new TenantNotFoundError(tenantId);
    return settings;
  }

  async save(tenantId: string, input: BusinessHoursSettings): Promise<BusinessHoursSettings> {
    await this.get(tenantId);
    if (!isValidTimeZone(input.timeZone)) {
      throw new DomainError('INVALID_TIME_ZONE', `Unknown time zone "${input.timeZone}".`);
    }
    if (input.weekly !== null) validateWeeklyHours(input.weekly);
    const settings: BusinessHoursSettings = {
      timeZone: input.timeZone,
      weekly: input.weekly,
      outOfHoursMessage: input.outOfHoursMessage?.trim() || null,
    };
    await this.hours.save(tenantId, settings);
    return settings;
  }
}
