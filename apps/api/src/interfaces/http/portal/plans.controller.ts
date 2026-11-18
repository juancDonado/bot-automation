import { Body, Get, Param, Patch, Post } from '@nestjs/common';
import { z } from 'zod';
import { ManagePlansUseCase } from '../../../application';
import type { Plan } from '../../../domain';
import { parseInput } from './parse-input.util';
import { PortalAccess, PortalController } from './portal-access.decorator';

/** 49.9 or "49.90" → "49.90"; the use case checks it is real money. */
const money = z
  .union([z.number().nonnegative(), z.string().trim()])
  .transform((value) => (typeof value === 'number' ? value.toFixed(2) : value));

const planFields = {
  name: z.string().max(80),
  monthlyPrice: money,
  currency: z.string().trim().toUpperCase(),
  description: z.string().max(1000),
  isActive: z.boolean(),
};

const createBodySchema = z
  .object({
    ...planFields,
    currency: planFields.currency.default('USD'),
    description: planFields.description.default(''),
    isActive: planFields.isActive.default(true),
  })
  .strict();

const updateBodySchema = z.object(planFields).partial().strict();

/** Plans offered to companies; only the platform admin manages them. */
@PortalController('portal/plans')
export class PlansController {
  constructor(private readonly plans: ManagePlansUseCase) {}

  @Get()
  @PortalAccess('plans.manage')
  async list(): Promise<{ plans: readonly Plan[] }> {
    return { plans: await this.plans.list() };
  }

  @Post()
  @PortalAccess('plans.manage')
  async create(@Body() body: unknown): Promise<Plan> {
    return this.plans.create(parseInput(createBodySchema, body));
  }

  @Patch(':planId')
  @PortalAccess('plans.manage')
  async update(@Param('planId') planId: string, @Body() body: unknown): Promise<Plan> {
    return this.plans.update(planId, parseInput(updateBodySchema, body));
  }
}
