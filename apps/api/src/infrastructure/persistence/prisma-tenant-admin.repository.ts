import { Injectable } from '@nestjs/common';
import type { TenantAdminRecord, TenantAdminRepositoryPort, TenantListRecord, TenantPatch } from '../../domain';
import { PrismaService } from '../prisma/prisma.service';
import { SecretCipher } from '../shared/secret-cipher';
import { toDomainChannelType } from './mappers/enum.mapper';
import { toSubscriptionTerms, toTenantAdminView } from './mappers/tenant.mapper';

const CHANNELS = {
  channelConfigs: { select: { channel: true }, orderBy: { channel: 'asc' } },
  subscription: { select: { expiresAt: true, plan: { select: { name: true } } } },
} as const;

/** Companies for the admin portal. Encrypts the hand-off secret on write; reads it only masked. */
@Injectable()
export class PrismaTenantAdminRepository implements TenantAdminRepositoryPort {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cipher: SecretCipher,
  ) {}

  async list(conversationsSince: Date): Promise<readonly TenantListRecord[]> {
    const rows = await this.prisma.tenant.findMany({
      orderBy: { name: 'asc' },
      include: {
        ...CHANNELS,
        _count: {
          select: { users: true, conversations: { where: { lastMessageAt: { gte: conversationsSince } } } },
        },
      },
    });
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      isActive: row.isActive,
      channels: row.channelConfigs.map((config) => toDomainChannelType(config.channel)),
      userCount: row._count.users,
      conversationsLast30Days: row._count.conversations,
      subscription: toSubscriptionTerms(row.subscription),
    }));
  }

  async findDetails(tenantId: string): Promise<TenantAdminRecord | null> {
    const row = await this.prisma.tenant.findUnique({ where: { id: tenantId }, include: CHANNELS });
    return row ? toTenantAdminView(row, this.cipher) : null;
  }

  async create(input: { readonly name: string }): Promise<{ readonly id: string }> {
    const row = await this.prisma.tenant.create({ data: { name: input.name }, select: { id: true } });
    return { id: row.id };
  }

  async update(tenantId: string, patch: TenantPatch): Promise<void> {
    const { handoffWebhookSecret, ...fields } = patch;
    await this.prisma.tenant.update({
      where: { id: tenantId },
      data: {
        ...fields,
        ...(handoffWebhookSecret !== undefined && { handoffWebhookSecret: this.cipher.encrypt(handoffWebhookSecret) }),
      },
    });
  }
}
