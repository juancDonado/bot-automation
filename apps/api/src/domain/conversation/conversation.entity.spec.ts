import { DomainError } from '../errors/domain.error';
import { ChannelType } from '../messaging/message-channel.enum';
import { ConversationStatus } from './conversation-status.enum';
import { Conversation } from './conversation.entity';

function conversationIn(status: ConversationStatus): Conversation {
  return Conversation.create({
    id: 'conv_1',
    tenantId: 'tenant_1',
    channel: ChannelType.WHATSAPP,
    externalConversationId: '5215500000000',
    contact: { externalId: '5215500000000', displayName: 'Jane Doe' },
    status,
    lastMessageAt: new Date('2026-01-01T00:00:00Z'),
  });
}

describe('Conversation', () => {
  describe('transitionTo', () => {
    it.each([
      [ConversationStatus.OPEN, ConversationStatus.WAITING_HUMAN],
      [ConversationStatus.WAITING_AI, ConversationStatus.WAITING_HUMAN],
      [ConversationStatus.WAITING_HUMAN, ConversationStatus.OPEN],
      [ConversationStatus.CLOSED, ConversationStatus.ARCHIVED],
      [ConversationStatus.CLOSED, ConversationStatus.OPEN],
    ])('allows %s -> %s', (from, to) => {
      expect(conversationIn(from).transitionTo(to).status).toBe(to);
    });

    it.each([
      [ConversationStatus.ARCHIVED, ConversationStatus.OPEN],
      [ConversationStatus.CLOSED, ConversationStatus.WAITING_HUMAN],
      [ConversationStatus.OPEN, ConversationStatus.ARCHIVED],
    ])('rejects %s -> %s with a DomainError', (from, to) => {
      expect(() => conversationIn(from).transitionTo(to)).toThrow(DomainError);
    });

    it('returns a new instance and leaves the original untouched', () => {
      const original = conversationIn(ConversationStatus.OPEN);

      const escalated = original.transitionTo(ConversationStatus.WAITING_HUMAN);

      expect(escalated).not.toBe(original);
      expect(original.status).toBe(ConversationStatus.OPEN);
      expect(escalated.id).toBe(original.id);
    });
  });

  describe('canTransitionTo', () => {
    it('agrees with transitionTo', () => {
      expect(conversationIn(ConversationStatus.OPEN).canTransitionTo(ConversationStatus.WAITING_HUMAN)).toBe(true);
      expect(conversationIn(ConversationStatus.CLOSED).canTransitionTo(ConversationStatus.WAITING_HUMAN)).toBe(false);
    });
  });

  describe('isAwaitingHuman', () => {
    it.each(Object.values(ConversationStatus))('is true only for WAITING_HUMAN (%s)', (status) => {
      expect(conversationIn(status).isAwaitingHuman).toBe(status === ConversationStatus.WAITING_HUMAN);
    });
  });

  describe('withLastMessageAt', () => {
    it('updates only the timestamp', () => {
      const original = conversationIn(ConversationStatus.OPEN);
      const timestamp = new Date('2026-02-01T12:00:00Z');

      const updated = original.withLastMessageAt(timestamp);

      expect(updated.lastMessageAt).toBe(timestamp);
      expect(updated.status).toBe(original.status);
      expect(original.lastMessageAt).not.toBe(timestamp);
    });
  });
});
