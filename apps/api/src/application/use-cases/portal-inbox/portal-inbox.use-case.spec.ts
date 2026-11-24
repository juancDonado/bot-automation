import type {
  ConversationAssignmentEventRepositoryPort,
  ConversationDetail,
  ConversationRepositoryPort,
  PortalConversationQueryPort,
  TenantChannelContext,
} from '../../../domain';
import { AssignmentEventType, ChannelType, Conversation, ConversationStatus } from '../../../domain';
import {
  ConversationAssignedToOtherError,
  ConversationClosedError,
  ConversationNotFoundError,
  ConversationNotWithHumanError,
  ReplyWindowClosedError,
} from '../../errors/application.error';
import type { ReplySenderService } from '../../services/reply-sender.service';
import type { ResolveTenantContextUseCase } from '../resolve-tenant-context/resolve-tenant-context.use-case';
import { PortalInboxUseCase } from './portal-inbox.use-case';

const TENANT = 'tenant_1';
const NOW = new Date('2026-11-21T12:00:00Z');
const HOUR = 60 * 60 * 1000;
const ANA = { userId: 'u_ana', name: 'Ana' };
const JUAN = { userId: 'u_juan', name: 'Juan' };
const CONTEXT = { tenantId: TENANT, channel: ChannelType.WHATSAPP } as TenantChannelContext;

function conversation(status: ConversationStatus, assignee: string | null = null, tenantId = TENANT): Conversation {
  const base = Conversation.create({
    id: 'conv_1',
    tenantId,
    channel: ChannelType.WHATSAPP,
    externalConversationId: '52199',
    contact: { externalId: '52199', displayName: 'Laura' },
    status,
    lastMessageAt: NOW,
  });
  return assignee ? base.assignTo(assignee, NOW) : base;
}

function detail(
  replyWindowEndsAt: Date | null,
  assignee: { id: string; name: string } | null = null,
): ConversationDetail {
  return {
    summary: {
      id: 'conv_1',
      channel: ChannelType.WHATSAPP,
      contact: { externalId: '52199', displayName: 'Laura' },
      status: ConversationStatus.WAITING_HUMAN,
      lastMessageAt: NOW,
      lastMessagePreview: null,
      hasLead: false,
      hasHandoff: false,
      assignee,
    },
    timeline: [],
    replyWindowEndsAt,
    aiSummary: null,
  };
}

describe('PortalInboxUseCase', () => {
  let conversations: jest.Mocked<ConversationRepositoryPort>;
  let events: jest.Mocked<ConversationAssignmentEventRepositoryPort>;
  let query: jest.Mocked<PortalConversationQueryPort>;
  let send: jest.Mock;
  let useCase: PortalInboxUseCase;

  beforeEach(() => {
    conversations = {
      findById: jest.fn(),
      findByExternalId: jest.fn(),
      listByStatus: jest.fn(),
      save: jest.fn(),
      assignIfUnchanged: jest.fn().mockResolvedValue(true),
      transitionIf: jest.fn().mockResolvedValue(true),
    };
    events = { save: jest.fn().mockResolvedValue(undefined) };
    query = {
      list: jest.fn(),
      counts: jest.fn(),
      contactProfile: jest.fn().mockResolvedValue(null),
      detail: jest.fn().mockResolvedValue(detail(new Date(NOW.getTime() + 20 * HOUR))),
    };
    send = jest.fn().mockResolvedValue({ id: 'm1' });
    const replySender = { send } as unknown as ReplySenderService;
    const resolveTenantContext = {
      execute: jest.fn().mockResolvedValue(CONTEXT),
    } as unknown as ResolveTenantContextUseCase;
    useCase = new PortalInboxUseCase(resolveTenantContext, replySender, conversations, events, query, () => NOW);
  });

  describe('take', () => {
    it('takes a conversation nobody holds: assigned to me, waiting for a human, a TAKEN mark', async () => {
      conversations.findById.mockResolvedValue(conversation(ConversationStatus.OPEN));

      await useCase.take(TENANT, 'conv_1', ANA);

      const [saved, expected] = conversations.assignIfUnchanged.mock.calls[0];
      expect(saved.assignedUserId).toBe('u_ana');
      expect(saved.status).toBe(ConversationStatus.WAITING_HUMAN);
      expect(expected).toBeNull();
      expect(events.save).toHaveBeenCalledWith(
        expect.objectContaining({ type: AssignmentEventType.TAKEN, actorName: 'Ana', fromName: null }),
      );
    });

    it('taking one someone else holds is a transfer from them', async () => {
      conversations.findById.mockResolvedValue(conversation(ConversationStatus.WAITING_HUMAN, 'u_ana'));
      query.detail.mockResolvedValue(detail(null, { id: 'u_ana', name: 'Ana' }));

      await useCase.take(TENANT, 'conv_1', JUAN);

      expect(conversations.assignIfUnchanged).toHaveBeenCalledWith(expect.anything(), 'u_ana');
      expect(events.save).toHaveBeenCalledWith(
        expect.objectContaining({ type: AssignmentEventType.TRANSFERRED, actorName: 'Juan', fromName: 'Ana' }),
      );
    });

    it('taking my own conversation changes nothing', async () => {
      conversations.findById.mockResolvedValue(conversation(ConversationStatus.WAITING_HUMAN, 'u_ana'));

      await useCase.take(TENANT, 'conv_1', ANA);

      expect(conversations.assignIfUnchanged).not.toHaveBeenCalled();
      expect(events.save).not.toHaveBeenCalled();
    });

    it('taking a conversation still marked as mine but back with the bot hands it to me again', async () => {
      conversations.findById.mockResolvedValue(
        conversation(ConversationStatus.WAITING_HUMAN, 'u_ana').transitionTo(ConversationStatus.OPEN),
      );

      await useCase.take(TENANT, 'conv_1', ANA);

      const [saved] = conversations.assignIfUnchanged.mock.calls[0];
      expect(saved.status).toBe(ConversationStatus.WAITING_HUMAN);
    });

    it('cannot take a closed conversation', async () => {
      conversations.findById.mockResolvedValue(conversation(ConversationStatus.CLOSED));

      await expect(useCase.take(TENANT, 'conv_1', ANA)).rejects.toThrow(ConversationClosedError);
    });

    it('when someone else takes it first, the second one is told who holds it', async () => {
      conversations.findById
        .mockResolvedValueOnce(conversation(ConversationStatus.OPEN))
        .mockResolvedValueOnce(conversation(ConversationStatus.WAITING_HUMAN, 'u_juan'));
      conversations.assignIfUnchanged.mockResolvedValue(false);
      query.detail.mockResolvedValue(detail(null, { id: 'u_juan', name: 'Juan' }));

      await expect(useCase.take(TENANT, 'conv_1', ANA)).rejects.toThrow(new ConversationAssignedToOtherError('Juan'));
      expect(events.save).not.toHaveBeenCalled();
    });

    it('a conversation of another company is not found', async () => {
      conversations.findById.mockResolvedValue(conversation(ConversationStatus.OPEN, null, 'tenant_2'));

      await expect(useCase.take(TENANT, 'conv_1', ANA)).rejects.toThrow(ConversationNotFoundError);
    });
  });

  describe('reply', () => {
    it('answers the customer in my name when I hold the conversation', async () => {
      conversations.findById.mockResolvedValue(conversation(ConversationStatus.WAITING_HUMAN, 'u_ana'));

      await useCase.reply(TENANT, 'conv_1', ANA, '  Hola  ');

      expect(send).toHaveBeenCalledWith(CONTEXT, expect.any(Conversation), 'Hola', undefined, ANA);
    });

    it('cannot write in a conversation someone else holds, and the channel is not called', async () => {
      conversations.findById.mockResolvedValue(conversation(ConversationStatus.WAITING_HUMAN, 'u_ana'));
      query.detail.mockResolvedValue(detail(new Date(NOW.getTime() + HOUR), { id: 'u_ana', name: 'Ana' }));

      await expect(useCase.reply(TENANT, 'conv_1', JUAN, 'Hola')).rejects.toThrow(
        new ConversationAssignedToOtherError('Ana'),
      );
      expect(send).not.toHaveBeenCalled();
    });

    it('answering one nobody holds takes it first', async () => {
      conversations.findById.mockResolvedValue(conversation(ConversationStatus.WAITING_HUMAN));

      await useCase.reply(TENANT, 'conv_1', ANA, 'Hola');

      expect(events.save).toHaveBeenCalledWith(expect.objectContaining({ type: AssignmentEventType.TAKEN }));
      expect(send).toHaveBeenCalled();
    });

    it('the window is closed exactly 24 h after the customer wrote', async () => {
      conversations.findById.mockResolvedValue(conversation(ConversationStatus.WAITING_HUMAN, 'u_ana'));
      query.detail.mockResolvedValue(detail(NOW));

      await expect(useCase.reply(TENANT, 'conv_1', ANA, 'Hola')).rejects.toThrow(ReplyWindowClosedError);
      expect(send).not.toHaveBeenCalled();
    });

    it('cannot write to a customer who never wrote', async () => {
      conversations.findById.mockResolvedValue(conversation(ConversationStatus.WAITING_HUMAN, 'u_ana'));
      query.detail.mockResolvedValue(detail(null));

      await expect(useCase.reply(TENANT, 'conv_1', ANA, 'Hola')).rejects.toThrow(ReplyWindowClosedError);
    });

    it('cannot write while the bot has the conversation', async () => {
      conversations.findById.mockResolvedValue(conversation(ConversationStatus.OPEN));

      await expect(useCase.reply(TENANT, 'conv_1', ANA, 'Hola')).rejects.toThrow(ConversationNotWithHumanError);
    });
  });

  describe('release', () => {
    it('gives the conversation back to the bot with nobody assigned and a RELEASED mark', async () => {
      conversations.findById.mockResolvedValue(conversation(ConversationStatus.WAITING_HUMAN, 'u_ana'));

      await useCase.release(TENANT, 'conv_1', JUAN);

      const [saved, expected] = conversations.assignIfUnchanged.mock.calls[0];
      expect(saved.status).toBe(ConversationStatus.OPEN);
      expect(saved.assignedUserId).toBeNull();
      expect(expected).toBe('u_ana');
      expect(events.save).toHaveBeenCalledWith(
        expect.objectContaining({ type: AssignmentEventType.RELEASED, actorName: 'Juan' }),
      );
    });

    it('cannot release a conversation the bot already has', async () => {
      conversations.findById.mockResolvedValue(conversation(ConversationStatus.OPEN));

      await expect(useCase.release(TENANT, 'conv_1', ANA)).rejects.toThrow(ConversationNotWithHumanError);
    });
  });
});
