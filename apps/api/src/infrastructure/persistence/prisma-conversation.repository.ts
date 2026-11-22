import { Injectable } from '@nestjs/common';
import type { ChannelType, Conversation, ConversationRepositoryPort, ConversationStatus } from '../../domain';
import { PrismaService } from '../prisma/prisma.service';
import { toPrismaChannelType, toPrismaConversationStatus } from './mappers/enum.mapper';
import { toDomainConversation } from './mappers/conversation.mapper';

@Injectable()
export class PrismaConversationRepository implements ConversationRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async findById(id: string): Promise<Conversation | null> {
    const row = await this.prisma.conversation.findUnique({ where: { id } });
    return row ? toDomainConversation(row) : null;
  }

  async findByExternalId(
    tenantId: string,
    channel: ChannelType,
    externalConversationId: string,
  ): Promise<Conversation | null> {
    const row = await this.prisma.conversation.findUnique({
      where: {
        tenantId_channel_externalConversationId: {
          tenantId,
          channel: toPrismaChannelType(channel),
          externalConversationId,
        },
      },
    });
    return row ? toDomainConversation(row) : null;
  }

  async listByStatus(tenantId: string, status: ConversationStatus, limit: number): Promise<readonly Conversation[]> {
    const rows = await this.prisma.conversation.findMany({
      where: { tenantId, status: toPrismaConversationStatus(status) },
      orderBy: { lastMessageAt: 'desc' },
      take: limit,
    });
    return rows.map(toDomainConversation);
  }

  async save(conversation: Conversation): Promise<void> {
    const data = {
      tenantId: conversation.tenantId,
      channel: toPrismaChannelType(conversation.channel),
      externalConversationId: conversation.externalConversationId,
      contactExternalId: conversation.contact.externalId,
      contactDisplayName: conversation.contact.displayName ?? null,
      status: toPrismaConversationStatus(conversation.status),
      lastMessageAt: conversation.lastMessageAt,
    };

    await this.prisma.conversation.upsert({
      where: { id: conversation.id },
      create: {
        id: conversation.id,
        ...data,
        assignedUserId: conversation.assignedUserId,
        assignedAt: conversation.assignedAt,
      },
      update: { lastMessageAt: data.lastMessageAt, contactDisplayName: data.contactDisplayName },
    });
  }

  async transitionIf(conversation: Conversation, expectedStatus: ConversationStatus): Promise<boolean> {
    const result = await this.prisma.conversation.updateMany({
      where: {
        id: conversation.id,
        tenantId: conversation.tenantId,
        status: toPrismaConversationStatus(expectedStatus),
      },
      data: {
        status: toPrismaConversationStatus(conversation.status),
        assignedUserId: conversation.assignedUserId,
        assignedAt: conversation.assignedAt,
      },
    });
    return result.count === 1;
  }

  async assignIfUnchanged(conversation: Conversation, expectedAssigneeId: string | null): Promise<boolean> {
    const result = await this.prisma.conversation.updateMany({
      where: { id: conversation.id, tenantId: conversation.tenantId, assignedUserId: expectedAssigneeId },
      data: {
        status: toPrismaConversationStatus(conversation.status),
        assignedUserId: conversation.assignedUserId,
        assignedAt: conversation.assignedAt,
      },
    });
    return result.count === 1;
  }
}
