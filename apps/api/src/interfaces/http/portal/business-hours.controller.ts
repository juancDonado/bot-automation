import { Body, Get, Param, Put } from '@nestjs/common';
import { z } from 'zod';
import { ManageBusinessHoursUseCase } from '../../../application';
import { type BusinessHoursSettings, DEFAULT_OUT_OF_HOURS_MESSAGE } from '../../../domain';
import { parseInput } from './parse-input.util';
import { PortalAccess, PortalController } from './portal-access.decorator';

const MAX_MESSAGE_LENGTH = 1000;

const dayHours = z
  .object({ from: z.string().max(5), to: z.string().max(5) })
  .strict()
  .nullable();
const weeklySchema = z
  .object({ mon: dayHours, tue: dayHours, wed: dayHours, thu: dayHours, fri: dayHours, sat: dayHours, sun: dayHours })
  .strict();
const saveSchema = z
  .object({
    timeZone: z.string().trim().min(1).max(64),
    weekly: weeklySchema.nullable(),
    outOfHoursMessage: z.string().max(MAX_MESSAGE_LENGTH).nullable(),
  })
  .strict();

type BusinessHoursView = BusinessHoursSettings & { readonly defaultOutOfHoursMessage: string };

/** When a company's team attends: its owner sets the hours and the out-of-hours message. */
@PortalController('portal/tenants/:tenantId/business-hours')
export class BusinessHoursController {
  constructor(private readonly hours: ManageBusinessHoursUseCase) {}

  @Get()
  @PortalAccess('hours.manage')
  async get(@Param('tenantId') tenantId: string): Promise<{ businessHours: BusinessHoursView }> {
    return { businessHours: toView(await this.hours.get(tenantId)) };
  }

  @Put()
  @PortalAccess('hours.manage')
  async save(
    @Param('tenantId') tenantId: string,
    @Body() body: unknown,
  ): Promise<{ businessHours: BusinessHoursView }> {
    return { businessHours: toView(await this.hours.save(tenantId, parseInput(saveSchema, body))) };
  }
}

function toView(settings: BusinessHoursSettings): BusinessHoursView {
  return { ...settings, defaultOutOfHoursMessage: DEFAULT_OUT_OF_HOURS_MESSAGE };
}
