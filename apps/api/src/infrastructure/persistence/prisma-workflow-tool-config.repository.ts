import { Injectable } from '@nestjs/common';
import type { WorkflowToolConfig, WorkflowToolConfigRepositoryPort } from '../../domain';
import { PrismaService } from '../prisma/prisma.service';
import { SecretCipher } from '../shared/secret-cipher';
import { toDomainWorkflowToolConfig } from './mappers/workflow-tool-config.mapper';

@Injectable()
export class PrismaWorkflowToolConfigRepository implements WorkflowToolConfigRepositoryPort {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cipher: SecretCipher,
  ) {}

  async listActive(tenantId: string): Promise<readonly WorkflowToolConfig[]> {
    const rows = await this.prisma.tenantWorkflowTool.findMany({
      where: { tenantId, isActive: true },
      orderBy: { name: 'asc' },
    });
    return rows.map((row) => toDomainWorkflowToolConfig(row, this.cipher));
  }
}
