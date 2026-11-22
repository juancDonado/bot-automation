import type { Conversation as PrismaConversation } from '@prisma/client';
import { Conversation } from '../../../domain';
import { toDomainChannelType, toDomainConversationStatus } from './enum.mapper';

export function toDomainConversation(row: PrismaConversation): Conversation {
  return Conversation.create({
    id: row.id,
    tenantId: row.tenantId,
    channel: toDomainChannelType(row.channel),
    externalConversationId: row.externalConversationId,
    contact: {
      externalId: row.contactExternalId,
      displayName: row.contactDisplayName ?? undefined,
    },
    status: toDomainConversationStatus(row.status),
    lastMessageAt: row.lastMessageAt,
    assignedUserId: row.assignedUserId,
    assignedAt: row.assignedAt,
  });
}
