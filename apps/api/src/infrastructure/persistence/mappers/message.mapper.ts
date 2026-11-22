import type { Conversation as PrismaConversation, Message as PrismaMessage } from '@prisma/client';
import type { MessageContent, MessageParticipant, NormalizedMessage } from '../../../domain';
import { businessParticipant, MessageDirection } from '../../../domain';
import { toDomainChannelType, toDomainMessageDeliveryStatus, toDomainMessageDirection } from './enum.mapper';

export type PrismaMessageWithConversation = PrismaMessage & {
  conversation: Pick<
    PrismaConversation,
    'channel' | 'externalConversationId' | 'contactExternalId' | 'contactDisplayName'
  >;
};

/**
 * Messages don't carry their own sender columns, so the sender is derived
 * from the direction: INBOUND messages come from the conversation's contact
 * (kept on the parent Conversation, hence the join), OUTBOUND ones from the
 * tenant's business account (see businessParticipant).
 */
export function toDomainNormalizedMessage(row: PrismaMessageWithConversation): NormalizedMessage {
  const direction = toDomainMessageDirection(row.direction);
  return {
    id: row.id,
    tenantId: row.tenantId,
    channel: toDomainChannelType(row.conversation.channel),
    externalConversationId: row.conversation.externalConversationId,
    externalMessageId: row.externalMessageId,
    sender: senderOf(row, direction),
    direction,
    content: row.content as unknown as MessageContent,
    timestamp: row.createdAt,
    rawMetadata: (row.rawMetadata as Readonly<Record<string, unknown>> | null) ?? undefined,
    deliveryStatus: toDomainMessageDeliveryStatus(row.deliveryStatus),
    inReplyToExternalMessageId: row.inReplyToExternalMessageId ?? undefined,
    ...(row.sentByUserId && row.sentByName ? { sentBy: { userId: row.sentByUserId, name: row.sentByName } } : {}),
  };
}

function senderOf(row: PrismaMessageWithConversation, direction: MessageDirection): MessageParticipant {
  if (direction === MessageDirection.OUTBOUND) {
    return businessParticipant(row.tenantId);
  }
  return {
    externalId: row.conversation.contactExternalId,
    displayName: row.conversation.contactDisplayName ?? undefined,
  };
}
