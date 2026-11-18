import type { Plan, PlanInput } from '@/domain/plan';

export interface PlansPort {
  list(): Promise<Plan[]>;
  create(input: PlanInput): Promise<Plan>;
  update(planId: string, patch: Partial<PlanInput>): Promise<Plan>;
}
