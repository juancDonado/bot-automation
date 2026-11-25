import { Inject, Injectable } from '@nestjs/common';
import type { Plan, PlanInput, PlanRepositoryPort } from '../../../domain';
import { CURRENCY_PATTERN, DomainError, MONEY_PATTERN } from '../../../domain';
import { PlanNotFoundError } from '../../errors/portal.errors';
import { PLAN_REPOSITORY_PORT } from '../../ports/injection-tokens';

/** The plans the platform admin offers. Prices are informative (billing happens outside). */
@Injectable()
export class ManagePlansUseCase {
  constructor(@Inject(PLAN_REPOSITORY_PORT) private readonly plans: PlanRepositoryPort) {}

  list(): Promise<readonly Plan[]> {
    return this.plans.list();
  }

  async create(input: PlanInput): Promise<Plan> {
    return this.plans.create(validPlan(input));
  }

  async update(planId: string, patch: Partial<PlanInput>): Promise<Plan> {
    if (!(await this.plans.find(planId))) throw new PlanNotFoundError(planId);
    return this.plans.update(planId, validPlan(patch));
  }
}

function validPlan<T extends Partial<PlanInput>>(input: T): T {
  const name = input.name?.trim();
  if (name !== undefined && !name) throw new DomainError('INVALID_INPUT', 'The plan name cannot be empty.');
  if (input.monthlyPrice !== undefined && !MONEY_PATTERN.test(input.monthlyPrice)) {
    throw new DomainError('INVALID_INPUT', 'monthlyPrice must be an amount like 49.90.');
  }
  if (input.currency !== undefined && !CURRENCY_PATTERN.test(input.currency)) {
    throw new DomainError('INVALID_INPUT', 'currency must be a 3-letter ISO code like USD.');
  }
  return name === undefined ? input : { ...input, name };
}
