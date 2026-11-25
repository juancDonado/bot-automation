import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { BusinessHoursRepositoryPort, BusinessHoursSettings } from '../../domain';
import { PrismaService } from '../prisma/prisma.service';
import { toWeeklyHours } from './mappers/business-hours.mapper';

@Injectable()
export class PrismaBusinessHoursRepository implements BusinessHoursRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async find(tenantId: string): Promise<BusinessHoursSettings | null> {
    const row = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { timeZone: true, businessHours: true, outOfHoursMessage: true },
    });
    if (!row) return null;
    return {
      timeZone: row.timeZone,
      weekly: toWeeklyHours(row.businessHours),
      outOfHoursMessage: row.outOfHoursMessage,
    };
  }

  async save(tenantId: string, settings: BusinessHoursSettings): Promise<void> {
    await this.prisma.tenant.update({
      where: { id: tenantId },
      data: {
        timeZone: settings.timeZone,
        // Prisma JSON border: readonly domain interfaces are not InputJsonValue to the compiler.
        businessHours:
          settings.weekly === null ? Prisma.DbNull : (settings.weekly as unknown as Prisma.InputJsonObject),
        outOfHoursMessage: settings.outOfHoursMessage,
      },
    });
  }
}
