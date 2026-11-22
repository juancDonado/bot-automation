import { Injectable } from '@nestjs/common';
import type { ConversationSummaryRecord, ConversationSummaryRepositoryPort } from '../../domain';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class PrismaConversationSummaryRepository implements ConversationSummaryRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async save(record: ConversationSummaryRecord): Promise<void> {
    await this.prisma.conversationSummary.create({
      data: {
        tenantId: record.tenantId,
        conversationId: record.conversationId,
        text: record.text,
        trigger: record.trigger,
        requestedByUserId: record.requestedByUserId,
        requestedByName: record.requestedByName,
        createdAt: record.at,
      },
    });
  }

  async latest(tenantId: string, conversationId: string): Promise<ConversationSummaryRecord | null> {
    const row = await this.prisma.conversationSummary.findFirst({
      where: { tenantId, conversationId },
      orderBy: { createdAt: 'desc' },
    });
    return row
      ? {
          tenantId: row.tenantId,
          conversationId: row.conversationId,
          text: row.text,
          trigger: row.trigger,
          requestedByUserId: row.requestedByUserId,
          requestedByName: row.requestedByName,
          at: row.createdAt,
        }
      : null;
  }
}
