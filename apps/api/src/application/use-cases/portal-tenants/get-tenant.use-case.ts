import { Inject, Injectable } from '@nestjs/common';
import type { TenantAdminRepositoryPort, TenantAdminView, TenantMemberView, User } from '../../../domain';
import { canPerform } from '../../../domain';
import { TenantNotFoundError } from '../../errors/application.error';
import { TENANT_ADMIN_REPOSITORY_PORT } from '../../ports/injection-tokens';
import { SubscriptionSummarizer } from '../subscriptions/subscription-summarizer';

/**
 * A company as the current user may see it: the platform admin gets every
 * field; owners and agents get no prompt and no webhook, and the
 * subscription only if their role may read it.
 */
@Injectable()
export class GetTenantUseCase {
  constructor(
    @Inject(TENANT_ADMIN_REPOSITORY_PORT) private readonly tenants: TenantAdminRepositoryPort,
    private readonly summarizer: SubscriptionSummarizer,
  ) {}

  async execute(user: User, tenantId: string): Promise<TenantAdminView | TenantMemberView> {
    const record = await this.tenants.findDetails(tenantId);
    if (!record) throw new TenantNotFoundError(tenantId);
    const details = this.summarizer.withSummary(record);
    if (user.isPlatformAdmin) return details;
    return {
      id: details.id,
      name: details.name,
      isActive: details.isActive,
      channels: details.channels,
      subscription: canPerform(user.role, 'subscription.read') ? details.subscription : null,
    };
  }
}
