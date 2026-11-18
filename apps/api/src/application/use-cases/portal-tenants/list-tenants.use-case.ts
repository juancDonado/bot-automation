import { Inject, Injectable, Optional } from '@nestjs/common';
import type { Clock, TenantAdminRepositoryPort, TenantListItem } from '../../../domain';
import { systemClock } from '../../../domain';
import { CLOCK, TENANT_ADMIN_REPOSITORY_PORT } from '../../ports/injection-tokens';
import { SubscriptionSummarizer } from '../subscriptions/subscription-summarizer';

const ACTIVITY_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

/** The platform admin's company list. */
@Injectable()
export class ListTenantsUseCase {
  constructor(
    @Inject(TENANT_ADMIN_REPOSITORY_PORT) private readonly tenants: TenantAdminRepositoryPort,
    private readonly summarizer: SubscriptionSummarizer,
    @Optional() @Inject(CLOCK) private readonly clock: Clock = systemClock,
  ) {}

  async execute(): Promise<TenantListItem[]> {
    const rows = await this.tenants.list(new Date(this.clock().getTime() - ACTIVITY_WINDOW_MS));
    return rows.map((row) => this.summarizer.withSummary(row));
  }
}
