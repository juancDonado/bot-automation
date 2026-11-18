import { Inject, Injectable } from '@nestjs/common';
import type { TenantAdminRepositoryPort, TenantAdminView } from '../../../domain';
import { TenantNotFoundError } from '../../errors/application.error';
import { TENANT_ADMIN_REPOSITORY_PORT } from '../../ports/injection-tokens';
import { SubscriptionSummarizer } from '../subscriptions/subscription-summarizer';
import { validTenantName } from './tenant-input';

/** Creates an active company with an empty prompt; channels and users come next. */
@Injectable()
export class CreateTenantUseCase {
  constructor(
    @Inject(TENANT_ADMIN_REPOSITORY_PORT) private readonly tenants: TenantAdminRepositoryPort,
    private readonly summarizer: SubscriptionSummarizer,
  ) {}

  async execute(input: { readonly name: string }): Promise<TenantAdminView> {
    const { id } = await this.tenants.create({ name: validTenantName(input.name) });
    const created = await this.tenants.findDetails(id);
    if (!created) throw new TenantNotFoundError(id);
    return this.summarizer.withSummary(created);
  }
}
