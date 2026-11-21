import { Injectable } from '@nestjs/common';
import type { TenantAiConfig } from '@prisma/client';
import type { StoredTenantAiConfig, TenantAiConfigRepositoryPort, TenantAiConfigUpsert } from '../../domain';
import { PrismaService } from '../prisma/prisma.service';
import { SecretCipher } from '../shared/secret-cipher';
import { toDomainAiProvider, toPrismaAiProvider } from './mappers/enum.mapper';

/** A tenant's own AI engine: the API key is encrypted at rest and decrypted only here. */
@Injectable()
export class PrismaTenantAiConfigRepository implements TenantAiConfigRepositoryPort {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cipher: SecretCipher,
  ) {}

  async find(tenantId: string): Promise<StoredTenantAiConfig | null> {
    const row = await this.prisma.tenantAiConfig.findUnique({ where: { tenantId } });
    return row ? this.toStored(row) : null;
  }

  async upsert(tenantId: string, input: TenantAiConfigUpsert): Promise<StoredTenantAiConfig> {
    const data = {
      provider: toPrismaAiProvider(input.provider),
      model: input.model,
      baseUrl: input.baseUrl,
      // Absent keeps the stored key, null clears it; a saved configuration starts with no recorded error.
      ...(input.apiKey !== undefined && {
        apiKey: input.apiKey === null ? null : this.cipher.encrypt(input.apiKey),
      }),
      lastError: null,
      lastErrorAt: null,
    };
    const row = await this.prisma.tenantAiConfig.upsert({
      where: { tenantId },
      create: { tenantId, ...data },
      update: data,
    });
    return this.toStored(row);
  }

  async remove(tenantId: string): Promise<void> {
    await this.prisma.tenantAiConfig.deleteMany({ where: { tenantId } });
  }

  async recordError(tenantId: string, message: string): Promise<void> {
    await this.prisma.tenantAiConfig.updateMany({
      where: { tenantId },
      data: { lastError: message, lastErrorAt: new Date() },
    });
  }

  private toStored(row: TenantAiConfig): StoredTenantAiConfig {
    return {
      tenantId: row.tenantId,
      provider: toDomainAiProvider(row.provider),
      model: row.model,
      baseUrl: row.baseUrl,
      apiKey: row.apiKey === null ? null : this.cipher.decrypt(row.apiKey),
      lastError:
        row.lastError !== null && row.lastErrorAt !== null ? { at: row.lastErrorAt, message: row.lastError } : null,
      updatedAt: row.updatedAt,
    };
  }
}
