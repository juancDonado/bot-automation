import { Body, Get, Param, Put } from '@nestjs/common';
import { z } from 'zod';
import { type AutoAssignmentSettings, ManageAutoAssignmentUseCase } from '../../../application';
import { parseInput } from './parse-input.util';
import { PortalAccess, PortalController } from './portal-access.decorator';

const saveSchema = z.object({ enabled: z.boolean() }).strict();

/** Automatic assignment of a company: its owner turns it on and sees who is on shift. */
@PortalController('portal/tenants/:tenantId/auto-assignment')
export class AutoAssignmentController {
  constructor(private readonly autoAssignment: ManageAutoAssignmentUseCase) {}

  @Get()
  @PortalAccess('hours.manage')
  async get(@Param('tenantId') tenantId: string): Promise<{ autoAssignment: AutoAssignmentSettings }> {
    return { autoAssignment: await this.autoAssignment.get(tenantId) };
  }

  @Put()
  @PortalAccess('hours.manage')
  async save(
    @Param('tenantId') tenantId: string,
    @Body() body: unknown,
  ): Promise<{ autoAssignment: AutoAssignmentSettings }> {
    const { enabled } = parseInput(saveSchema, body);
    return { autoAssignment: await this.autoAssignment.set(tenantId, enabled) };
  }
}
