import { Injectable } from '@nestjs/common';
import type { ConversationAssignmentEvent, ConversationAssignmentEventRepositoryPort } from '../../domain';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class PrismaConversationAssignmentEventRepository implements ConversationAssignmentEventRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async save(event: ConversationAssignmentEvent): Promise<void> {
    await this.prisma.conversationAssignmentEvent.create({
      data: {
        tenantId: event.tenantId,
        conversationId: event.conversationId,
        type: event.type,
        actorUserId: event.actorUserId,
        actorName: event.actorName,
        fromName: event.fromName,
        createdAt: event.at,
      },
    });
  }
}
