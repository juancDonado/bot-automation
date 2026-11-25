import { Inject, Injectable } from '@nestjs/common';
import type {
  PlanRepositoryPort,
  SubscriptionInput,
  SubscriptionRepositoryPort,
  TenantRepositoryPort,
} from '../../../domain';
import { DomainError } from '../../../domain';
import { TenantNotFoundError } from '../../errors/application.error';
import { PlanNotFoundError } from '../../errors/portal.errors';
import {
  PLAN_REPOSITORY_PORT,
  SUBSCRIPTION_REPOSITORY_PORT,
  TENANT_REPOSITORY_PORT,
} from '../../ports/injection-tokens';
import { SubscriptionSummarizer } from './subscription-summarizer';
import { type SubscriptionDetails, toSubscriptionDetails } from './subscription-view';

/** Gives a company a plan and its dates (or changes them). */
@Injectable()
export class SetSubscriptionUseCase {
  constructor(
    @Inject(SUBSCRIPTION_REPOSITORY_PORT) private readonly subscriptions: SubscriptionRepositoryPort,
    @Inject(PLAN_REPOSITORY_PORT) private readonly plans: PlanRepositoryPort,
    @Inject(TENANT_REPOSITORY_PORT) private readonly tenants: TenantRepositoryPort,
    private readonly summarizer: SubscriptionSummarizer,
  ) {}

  async execute(tenantId: string, input: SubscriptionInput): Promise<SubscriptionDetails> {
    if (input.expiresAt <= input.startsAt)
      throw new DomainError('END_BEFORE_START', 'expiresAt must be after startsAt.');
    if (!(await this.tenants.findById(tenantId))) throw new TenantNotFoundError(tenantId);
    if (!(await this.plans.find(input.planId))) throw new PlanNotFoundError(input.planId);
    return toSubscriptionDetails(await this.subscriptions.upsert(tenantId, input), this.summarizer);
  }
}
