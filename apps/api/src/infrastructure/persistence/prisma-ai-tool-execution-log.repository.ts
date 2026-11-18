import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { AIToolExecutionLogEntry, AIToolExecutionLogRepositoryPort } from '../../domain';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class PrismaAiToolExecutionLogRepository implements AIToolExecutionLogRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async record(entry: AIToolExecutionLogEntry): Promise<void> {
    await this.prisma.aiToolExecutionLog.create({
      data: {
        tenantId: entry.tenantId,
        conversationId: entry.conversationId,
        toolName: entry.toolCall.name,
        arguments: entry.toolCall.arguments as Prisma.InputJsonObject,
        result: entry.result as unknown as Prisma.InputJsonObject,
        succeeded: entry.result.succeeded,
        countedAsLead: entry.countedAsLead,
      },
    });
  }
}
