import {
  ChannelType as PrismaChannelType,
  MessageDeliveryStatus as PrismaMessageDeliveryStatus,
  MessageDirection as PrismaMessageDirection,
} from '@prisma/client';
import { ChannelType, MessageDeliveryStatus, MessageDirection } from '../../../domain';
import type { PrismaMessageWithConversation } from './message.mapper';
import { toDomainNormalizedMessage } from './message.mapper';

function row(direction: PrismaMessageDirection): PrismaMessageWithConversation {
  return {
    id: 'msg_1',
    tenantId: 'tenant_1',
    conversationId: 'conv_1',
    externalMessageId: 'wamid.1',
    direction,
    contentType: 'TEXT',
    content: { type: 'TEXT', text: 'Hola' },
    rawMetadata: null,
    deliveryStatus: PrismaMessageDeliveryStatus.SENT,
    inReplyToExternalMessageId: null,
    sentByUserId: null,
    sentByName: null,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    conversation: {
      channel: PrismaChannelType.WHATSAPP,
      externalConversationId: '5215500000000',
      contactExternalId: '5215500000000',
      contactDisplayName: 'Jane Doe',
    },
  };
}

describe('toDomainNormalizedMessage', () => {
  it('attributes INBOUND messages to the conversation contact', () => {
    const message = toDomainNormalizedMessage(row(PrismaMessageDirection.INBOUND));

    expect(message.direction).toBe(MessageDirection.INBOUND);
    expect(message.sender).toEqual({ externalId: '5215500000000', displayName: 'Jane Doe' });
  });

  it('attributes OUTBOUND messages to the tenant business account, not the contact', () => {
    const message = toDomainNormalizedMessage(row(PrismaMessageDirection.OUTBOUND));

    expect(message.direction).toBe(MessageDirection.OUTBOUND);
    expect(message.sender).toEqual({ externalId: 'tenant_1' });
  });

  it('maps the conversation and content fields', () => {
    expect(toDomainNormalizedMessage(row(PrismaMessageDirection.INBOUND))).toMatchObject({
      id: 'msg_1',
      tenantId: 'tenant_1',
      channel: ChannelType.WHATSAPP,
      externalConversationId: '5215500000000',
      externalMessageId: 'wamid.1',
      content: { type: 'TEXT', text: 'Hola' },
      timestamp: new Date('2026-01-01T00:00:00Z'),
      rawMetadata: undefined,
      deliveryStatus: MessageDeliveryStatus.SENT,
      inReplyToExternalMessageId: undefined,
    });
  });

  it('maps the outbox fields of a pending bot reply', () => {
    const message = toDomainNormalizedMessage({
      ...row(PrismaMessageDirection.OUTBOUND),
      deliveryStatus: PrismaMessageDeliveryStatus.PENDING,
      inReplyToExternalMessageId: 'wamid.in1',
    });

    expect(message.deliveryStatus).toBe(MessageDeliveryStatus.PENDING);
    expect(message.inReplyToExternalMessageId).toBe('wamid.in1');
  });
});
