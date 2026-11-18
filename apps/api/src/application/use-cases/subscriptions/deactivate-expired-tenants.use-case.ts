import { Inject, Injectable, Logger } from '@nestjs/common';
import type { SubscriptionRepositoryPort, TenantAdminRepositoryPort } from '../../../domain';
import { addDays } from '../../../domain';
import {
  SUBSCRIPTION_GRACE_DAYS,
  SUBSCRIPTION_REPOSITORY_PORT,
  TENANT_ADMIN_REPOSITORY_PORT,
} from '../../ports/injection-tokens';

/**
 * Daily job (spec §4.7): turns off every active company whose subscription
 * expired more than the grace period ago — same effect as deactivating it by
 * hand (no portal, no bot). Idempotent: inactive companies are not returned
 * again. A company without a subscription never expires.
 */
@Injectable()
export class DeactivateExpiredTenantsUseCase {
  private readonly logger = new Logger(DeactivateExpiredTenantsUseCase.name);

  constructor(
    @Inject(SUBSCRIPTION_REPOSITORY_PORT) private readonly subscriptions: SubscriptionRepositoryPort,
    @Inject(TENANT_ADMIN_REPOSITORY_PORT) private readonly tenants: TenantAdminRepositoryPort,
    @Inject(SUBSCRIPTION_GRACE_DAYS) private readonly graceDays: number,
  ) {}

  async execute(now: Date): Promise<{ deactivated: readonly string[] }> {
    const expired = await this.subscriptions.findActiveTenantsExpiredBefore(addDays(now, -this.graceDays));
    for (const subscription of expired) {
      await this.tenants.update(subscription.tenantId, { isActive: false });
      this.logger.log(
        `Tenant ${subscription.tenantId} deactivated: subscription expired on ${subscription.expiresAt.toISOString()}, grace of ${this.graceDays} days elapsed.`,
      );
    }
    return { deactivated: expired.map((subscription) => subscription.tenantId) };
  }
}
