import { Injectable } from '@nestjs/common';
import type { ConversationHandoffRepositoryPort } from '../../domain';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class PrismaConversationHandoffRepository implements ConversationHandoffRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async record(entry: {
    readonly tenantId: string;
    readonly conversationId: string;
    readonly reason: string;
  }): Promise<void> {
    await this.prisma.conversationHandoff.create({
      data: { tenantId: entry.tenantId, conversationId: entry.conversationId, reason: entry.reason },
    });
  }
}
