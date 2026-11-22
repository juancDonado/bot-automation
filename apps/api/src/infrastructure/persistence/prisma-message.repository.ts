import { Injectable } from '@nestjs/common';
import type { MessageRepositoryPort, NormalizedMessage, SendMessageResult } from '../../domain';
import { MessageDeliveryStatus, MessageDirection } from '../../domain';
import { PrismaService } from '../prisma/prisma.service';
import { toPrismaChannelType, toPrismaMessageDeliveryStatus, toPrismaMessageDirection } from './mappers/enum.mapper';
import { toDomainNormalizedMessage } from './mappers/message.mapper';

const CONVERSATION_SELECT = {
  channel: true,
  externalConversationId: true,
  contactExternalId: true,
  contactDisplayName: true,
} as const;

@Injectable()
export class PrismaMessageRepository implements MessageRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async save(message: NormalizedMessage): Promise<void> {
    const conversation = await this.prisma.conversation.findUniqueOrThrow({
      where: {
        tenantId_channel_externalConversationId: {
          tenantId: message.tenantId,
          channel: toPrismaChannelType(message.channel),
          externalConversationId: message.externalConversationId,
        },
      },
      select: { id: true },
    });

    const data = {
      tenantId: message.tenantId,
      conversationId: conversation.id,
      externalMessageId: message.externalMessageId,
      direction: toPrismaMessageDirection(message.direction),
      contentType: message.content.type,
      content: message.content as object,
      rawMetadata: (message.rawMetadata as object | undefined) ?? undefined,
      deliveryStatus: toPrismaMessageDeliveryStatus(message.deliveryStatus ?? MessageDeliveryStatus.SENT),
      inReplyToExternalMessageId: message.inReplyToExternalMessageId ?? null,
      sentByUserId: message.sentBy?.userId ?? null,
      sentByName: message.sentBy?.name ?? null,
      createdAt: message.timestamp,
    };

    await this.prisma.message.upsert({
      where: {
        tenantId_externalMessageId: { tenantId: message.tenantId, externalMessageId: message.externalMessageId },
      },
      create: { id: message.id, ...data },
      update: data,
    });
  }

  async listByConversation(conversationId: string, limit: number): Promise<readonly NormalizedMessage[]> {
    const rows = await this.prisma.message.findMany({
      where: { conversationId },
      orderBy: { createdAt: 'desc' },
      take: limit,
      include: { conversation: { select: CONVERSATION_SELECT } },
    });

    return rows.reverse().map(toDomainNormalizedMessage);
  }

  async findReplyTo(tenantId: string, inboundExternalMessageId: string): Promise<NormalizedMessage | null> {
    const row = await this.prisma.message.findFirst({
      where: {
        tenantId,
        inReplyToExternalMessageId: inboundExternalMessageId,
        direction: toPrismaMessageDirection(MessageDirection.OUTBOUND),
      },
      orderBy: { createdAt: 'desc' },
      include: { conversation: { select: CONVERSATION_SELECT } },
    });
    return row ? toDomainNormalizedMessage(row) : null;
  }

  async markSent(tenantId: string, messageId: string, result: SendMessageResult): Promise<void> {
    // updateMany so the tenant filter is part of the write, not just the id.
    await this.prisma.message.updateMany({
      where: { id: messageId, tenantId },
      data: {
        externalMessageId: result.externalMessageId,
        deliveryStatus: toPrismaMessageDeliveryStatus(MessageDeliveryStatus.SENT),
        createdAt: result.sentAt,
      },
    });
  }

  async discard(tenantId: string, messageId: string): Promise<void> {
    await this.prisma.message.deleteMany({ where: { id: messageId, tenantId, deliveryStatus: 'PENDING' } });
  }
}
