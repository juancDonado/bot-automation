import { Injectable } from '@nestjs/common';
import type { ChannelType, Tenant, TenantChannelContext, TenantRepositoryPort } from '../../domain';
import { PrismaService } from '../prisma/prisma.service';
import { SecretCipher } from '../shared/secret-cipher';
import { toPrismaChannelType } from './mappers/enum.mapper';
import { toDomainTenant, toDomainTenantChannelContext, CHANNEL_CONTEXT_TENANT_FIELDS } from './mappers/tenant.mapper';

@Injectable()
export class PrismaTenantRepository implements TenantRepositoryPort {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cipher: SecretCipher,
  ) {}

  async findById(tenantId: string): Promise<Tenant | null> {
    const row = await this.prisma.tenant.findUnique({ where: { id: tenantId } });
    return row ? toDomainTenant(row) : null;
  }

  async findChannelContext(tenantId: string, channel: ChannelType): Promise<TenantChannelContext | null> {
    const row = await this.prisma.tenantChannelConfig.findUnique({
      where: { tenantId_channel: { tenantId, channel: toPrismaChannelType(channel) } },
      include: { tenant: { select: CHANNEL_CONTEXT_TENANT_FIELDS } },
    });
    return row ? toDomainTenantChannelContext(row, this.cipher) : null;
  }
}
