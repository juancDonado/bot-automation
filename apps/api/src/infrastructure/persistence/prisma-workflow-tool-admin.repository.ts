import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ToolNameTakenError, ToolNotFoundError } from '../../application';
import type { ToolInput, ToolView, WorkflowToolAdminRepositoryPort } from '../../domain';
import { PrismaService } from '../prisma/prisma.service';
import { SecretCipher } from '../shared/secret-cipher';
import { toToolView } from './mappers/workflow-tool-config.mapper';

/** A company's workflow tools for the portal; every query is scoped by tenantId. */
@Injectable()
export class PrismaWorkflowToolAdminRepository implements WorkflowToolAdminRepositoryPort {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cipher: SecretCipher,
  ) {}

  async list(tenantId: string): Promise<readonly ToolView[]> {
    const rows = await this.prisma.tenantWorkflowTool.findMany({ where: { tenantId }, orderBy: { name: 'asc' } });
    return rows.map((row) => toToolView(row, this.cipher));
  }

  async find(tenantId: string, toolId: string): Promise<ToolView | null> {
    const row = await this.prisma.tenantWorkflowTool.findFirst({ where: { id: toolId, tenantId } });
    return row ? toToolView(row, this.cipher) : null;
  }

  async create(tenantId: string, input: ToolInput): Promise<ToolView> {
    return this.mapNameClash(input.name, async () => {
      const row = await this.prisma.tenantWorkflowTool.create({
        data: { ...this.toData(input), tenantId } as Prisma.TenantWorkflowToolUncheckedCreateInput,
      });
      return toToolView(row, this.cipher);
    });
  }

  async update(tenantId: string, toolId: string, patch: Partial<ToolInput>): Promise<ToolView> {
    return this.mapNameClash(patch.name ?? '', async () => {
      const { count } = await this.prisma.tenantWorkflowTool.updateMany({
        where: { id: toolId, tenantId },
        data: this.toData(patch),
      });
      if (count === 0) throw new ToolNotFoundError(toolId);
      const updated = await this.find(tenantId, toolId);
      if (!updated) throw new ToolNotFoundError(toolId);
      return updated;
    });
  }

  async delete(tenantId: string, toolId: string): Promise<void> {
    const { count } = await this.prisma.tenantWorkflowTool.deleteMany({ where: { id: toolId, tenantId } });
    if (count === 0) throw new ToolNotFoundError(toolId);
  }

  private toData(input: Partial<ToolInput>): Prisma.TenantWorkflowToolUpdateManyMutationInput {
    const { webhookSecret, parametersSchema, ...rest } = input;
    return {
      ...rest,
      ...(parametersSchema !== undefined && { parametersSchema: parametersSchema as Prisma.InputJsonValue }),
      ...(webhookSecret !== undefined && { webhookSecret: this.cipher.encrypt(webhookSecret) }),
    };
  }

  private async mapNameClash<T>(name: string, run: () => Promise<T>): Promise<T> {
    try {
      return await run();
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ToolNameTakenError(name);
      }
      throw error;
    }
  }
}
