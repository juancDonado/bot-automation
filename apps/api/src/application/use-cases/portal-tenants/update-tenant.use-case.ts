import { Inject, Injectable } from '@nestjs/common';
import type { TenantAdminRepositoryPort, TenantAdminView, TenantPatch } from '../../../domain';
import { TenantNotFoundError } from '../../errors/application.error';
import { TENANT_ADMIN_REPOSITORY_PORT } from '../../ports/injection-tokens';
import { SubscriptionSummarizer } from '../subscriptions/subscription-summarizer';
import { assertValidPrompt, validTenantName } from './tenant-input';

/**
 * Edits a company. `isActive: false` needs nothing else: the bot
 * (ResolveTenantContext) and the portal (ResolveSessionUser) both check it
 * on every message / request. An empty webhook secret keeps the stored one.
 */
@Injectable()
export class UpdateTenantUseCase {
  constructor(
    @Inject(TENANT_ADMIN_REPOSITORY_PORT) private readonly tenants: TenantAdminRepositoryPort,
    private readonly summarizer: SubscriptionSummarizer,
  ) {}

  async execute(tenantId: string, patch: TenantPatch): Promise<TenantAdminView> {
    if (!(await this.tenants.findDetails(tenantId))) throw new TenantNotFoundError(tenantId);

    const { handoffWebhookSecret, ...rest } = patch;
    const changes: TenantPatch = {
      ...rest,
      ...(rest.name !== undefined && { name: validTenantName(rest.name) }),
      ...(handoffWebhookSecret?.trim() && { handoffWebhookSecret: handoffWebhookSecret.trim() }),
    };
    if (changes.aiSystemPrompt !== undefined) assertValidPrompt(changes.aiSystemPrompt);

    await this.tenants.update(tenantId, changes);
    const updated = await this.tenants.findDetails(tenantId);
    if (!updated) throw new TenantNotFoundError(tenantId);
    return this.summarizer.withSummary(updated);
  }
}
