import type { Plan, PlanInput } from '../subscriptions/subscription.model';

/** Throws PlanNameTakenError on a duplicate name and PlanNotFoundError on an unknown id (update). */
export interface PlanRepositoryPort {
  list(): Promise<readonly Plan[]>;
  find(planId: string): Promise<Plan | null>;
  create(input: PlanInput): Promise<Plan>;
  update(planId: string, patch: Partial<PlanInput>): Promise<Plan>;
}
