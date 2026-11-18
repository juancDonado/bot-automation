import { Inject, Injectable } from '@nestjs/common';
import type { ChannelType, TenantChannelContext, TenantRepositoryPort } from '../../../domain';
import {
  TenantChannelInactiveError,
  TenantChannelNotConfiguredError,
  TenantInactiveError,
  TenantNotFoundError,
} from '../../errors/application.error';
import { TENANT_REPOSITORY_PORT } from '../../ports/injection-tokens';

@Injectable()
export class ResolveTenantContextUseCase {
  constructor(@Inject(TENANT_REPOSITORY_PORT) private readonly tenantRepository: TenantRepositoryPort) {}

  async execute(tenantId: string, channel: ChannelType): Promise<TenantChannelContext> {
    const tenant = await this.tenantRepository.findById(tenantId);
    if (!tenant) {
      throw new TenantNotFoundError(tenantId);
    }
    if (!tenant.isActive) {
      throw new TenantInactiveError(tenantId);
    }

    const context = await this.tenantRepository.findChannelContext(tenantId, channel);
    if (!context) {
      throw new TenantChannelNotConfiguredError(tenantId, channel);
    }
    if (!context.isActive) {
      throw new TenantChannelInactiveError(tenantId, channel);
    }

    return context;
  }
}
