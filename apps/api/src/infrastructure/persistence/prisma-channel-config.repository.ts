import { Injectable } from '@nestjs/common';
import type { ChannelConfigRepositoryPort, ChannelType, StoredChannelConfig } from '../../domain';
import { PrismaService } from '../prisma/prisma.service';
import { decryptCredentials, encryptCredentials, SecretCipher } from '../shared/secret-cipher';
import { toDomainChannelType, toPrismaChannelType } from './mappers/enum.mapper';

/** Channel credentials for the portal: encrypted at rest, decrypted only here. */
@Injectable()
export class PrismaChannelConfigRepository implements ChannelConfigRepositoryPort {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cipher: SecretCipher,
  ) {}

  async list(tenantId: string): Promise<readonly StoredChannelConfig[]> {
    const rows = await this.prisma.tenantChannelConfig.findMany({ where: { tenantId } });
    return rows.map((row) => this.toStored(row));
  }

  async find(tenantId: string, channel: ChannelType): Promise<StoredChannelConfig | null> {
    const row = await this.prisma.tenantChannelConfig.findUnique({
      where: { tenantId_channel: { tenantId, channel: toPrismaChannelType(channel) } },
    });
    return row ? this.toStored(row) : null;
  }

  async upsert(tenantId: string, channel: ChannelType, credentials: Readonly<Record<string, string>>): Promise<void> {
    const encrypted = encryptCredentials(credentials, this.cipher);
    const prismaChannel = toPrismaChannelType(channel);
    await this.prisma.tenantChannelConfig.upsert({
      where: { tenantId_channel: { tenantId, channel: prismaChannel } },
      create: { tenantId, channel: prismaChannel, credentials: encrypted },
      update: { credentials: encrypted },
    });
  }

  async setActive(tenantId: string, channel: ChannelType, isActive: boolean): Promise<void> {
    await this.prisma.tenantChannelConfig.update({
      where: { tenantId_channel: { tenantId, channel: toPrismaChannelType(channel) } },
      data: { isActive },
    });
  }

  private toStored(row: {
    channel: Parameters<typeof toDomainChannelType>[0];
    credentials: unknown;
    isActive: boolean;
  }): StoredChannelConfig {
    return {
      channel: toDomainChannelType(row.channel),
      credentials: decryptCredentials(row.credentials as Readonly<Record<string, string>>, this.cipher),
      isActive: row.isActive,
    };
  }
}
