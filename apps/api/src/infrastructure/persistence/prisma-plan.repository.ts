import { Injectable } from '@nestjs/common';
import { Prisma, type Plan as PrismaPlan } from '@prisma/client';
import { PlanNameTakenError, PlanNotFoundError } from '../../application';
import type { Plan, PlanInput, PlanRepositoryPort } from '../../domain';
import { PrismaService } from '../prisma/prisma.service';

function toPlan(row: PrismaPlan): Plan {
  return {
    id: row.id,
    name: row.name,
    monthlyPrice: row.monthlyPrice.toFixed(2),
    currency: row.currency,
    description: row.description,
    isActive: row.isActive,
  };
}

@Injectable()
export class PrismaPlanRepository implements PlanRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async list(): Promise<readonly Plan[]> {
    return (await this.prisma.plan.findMany({ orderBy: { name: 'asc' } })).map(toPlan);
  }

  async find(planId: string): Promise<Plan | null> {
    const row = await this.prisma.plan.findUnique({ where: { id: planId } });
    return row ? toPlan(row) : null;
  }

  async create(input: PlanInput): Promise<Plan> {
    return this.mapErrors(input.name, '(new)', async () => toPlan(await this.prisma.plan.create({ data: input })));
  }

  async update(planId: string, patch: Partial<PlanInput>): Promise<Plan> {
    return this.mapErrors(patch.name ?? '', planId, async () =>
      toPlan(await this.prisma.plan.update({ where: { id: planId }, data: patch })),
    );
  }

  private async mapErrors<T>(name: string, planId: string, run: () => Promise<T>): Promise<T> {
    try {
      return await run();
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002') throw new PlanNameTakenError(name);
        if (error.code === 'P2025') throw new PlanNotFoundError(planId);
      }
      throw error;
    }
  }
}
