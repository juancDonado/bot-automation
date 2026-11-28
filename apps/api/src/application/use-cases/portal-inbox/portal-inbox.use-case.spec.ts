import type {
  ConversationAssignmentEventRepositoryPort,
  ConversationDetail,
  ConversationRepositoryPort,
  MessageTemplate,
  PortalConversationQueryPort,
  TenantChannelContext,
  WhatsAppTemplatePort,
} from '../../../domain';
import { AssignmentEventType, ChannelType, Conversation, ConversationStatus } from '../../../domain';
import {
  ConversationAssignedToOtherError,
  ConversationClosedError,
  ConversationNotFoundError,
  ConversationNotWithHumanError,
  ReplyWindowClosedError,
} from '../../errors/application.error';
import {
  ReplyWindowOpenError,
  TemplateNotAvailableError,
  TemplatesNotConfiguredError,
  TemplatesWhatsAppOnlyError,
} from '../../errors/portal.errors';
import type { ReplySenderService } from '../../services/reply-sender.service';
import type { ResolveTenantContextUseCase } from '../resolve-tenant-context/resolve-tenant-context.use-case';
import { PortalInboxUseCase } from './portal-inbox.use-case';

const TENANT = 'tenant_1';
const NOW = new Date('2026-11-21T12:00:00Z');
const HOUR = 60 * 60 * 1000;
const ANA = { userId: 'u_ana', name: 'Ana' };
const JUAN = { userId: 'u_juan', name: 'Juan' };
const CONTEXT = {
  tenantId: TENANT,
  channel: ChannelType.WHATSAPP,
  credentials: { businessAccountId: 'waba_1', accessToken: 'token' },
} as unknown as TenantChannelContext;
const TEMPLATE: MessageTemplate = {
  name: 'retomar',
  language: 'es_CO',
  category: 'UTILITY',
  header: null,
  body: 'Hola {{1}}, ¿seguimos?',
  footer: null,
  buttons: [],
  variables: ['1'],
  supported: true,
};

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
      tags: [],
      pipeline: null,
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
  let templates: jest.Mocked<WhatsAppTemplatePort>;
  let resolveTenantContext: { execute: jest.Mock };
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
      pipelineBoard: jest.fn(),
      detail: jest.fn().mockResolvedValue(detail(new Date(NOW.getTime() + 20 * HOUR))),
    };
    send = jest.fn().mockResolvedValue({ id: 'm1' });
    const replySender = { send } as unknown as ReplySenderService;
    resolveTenantContext = { execute: jest.fn().mockResolvedValue(CONTEXT) };
    templates = { listApproved: jest.fn().mockResolvedValue([TEMPLATE]) };
    useCase = new PortalInboxUseCase(
      resolveTenantContext as unknown as ResolveTenantContextUseCase,
      replySender,
      conversations,
      events,
      query,
      templates,
      () => NOW,
    );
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

  describe('sendTemplate', () => {
    const CHOICE = { name: 'retomar', language: 'es_CO', parameters: { 1: ' Laura ' } };
    const closedWindow = () => query.detail.mockResolvedValue(detail(new Date(NOW.getTime() - HOUR)));

    beforeEach(closedWindow);

    it('retakes a conversation the bot had: the template goes in my name with its text filled in', async () => {
      conversations.findById.mockResolvedValue(conversation(ConversationStatus.OPEN));

      await useCase.sendTemplate(TENANT, 'conv_1', ANA, CHOICE);

      const [saved] = conversations.assignIfUnchanged.mock.calls[0];
      expect(saved.assignedUserId).toBe('u_ana');
      expect(saved.status).toBe(ConversationStatus.WAITING_HUMAN);
      expect(templates.listApproved).toHaveBeenCalledWith(CONTEXT.credentials);
      expect(send).toHaveBeenCalledWith(
        CONTEXT,
        expect.any(Conversation),
        {
          type: 'TEMPLATE',
          name: 'retomar',
          language: 'es_CO',
          parameters: { 1: 'Laura' },
          text: 'Hola Laura, ¿seguimos?',
        },
        undefined,
        ANA,
      );
    });

    it('reopens a closed conversation', async () => {
      conversations.findById.mockResolvedValue(conversation(ConversationStatus.CLOSED));

      await useCase.sendTemplate(TENANT, 'conv_1', ANA, CHOICE);

      const [saved] = conversations.assignIfUnchanged.mock.calls[0];
      expect(saved.status).toBe(ConversationStatus.WAITING_HUMAN);
      expect(send).toHaveBeenCalled();
    });

    it('works for a customer who never wrote', async () => {
      conversations.findById.mockResolvedValue(conversation(ConversationStatus.OPEN));
      query.detail.mockResolvedValue(detail(null));

      await useCase.sendTemplate(TENANT, 'conv_1', ANA, CHOICE);

      expect(send).toHaveBeenCalled();
    });

    it('is not needed while the 24 h window is open', async () => {
      conversations.findById.mockResolvedValue(conversation(ConversationStatus.WAITING_HUMAN, 'u_ana'));
      query.detail.mockResolvedValue(detail(new Date(NOW.getTime() + HOUR)));

      await expect(useCase.sendTemplate(TENANT, 'conv_1', ANA, CHOICE)).rejects.toThrow(ReplyWindowOpenError);
      expect(send).not.toHaveBeenCalled();
    });

    it('is only for WhatsApp', async () => {
      conversations.findById.mockResolvedValue(
        Conversation.create({
          id: 'conv_1',
          tenantId: TENANT,
          channel: ChannelType.INSTAGRAM,
          externalConversationId: 'ig_1',
          contact: { externalId: 'ig_1', displayName: 'Laura' },
          status: ConversationStatus.OPEN,
          lastMessageAt: NOW,
        }),
      );

      await expect(useCase.sendTemplate(TENANT, 'conv_1', ANA, CHOICE)).rejects.toThrow(TemplatesWhatsAppOnlyError);
    });

    it('cannot reopen an archived conversation', async () => {
      conversations.findById.mockResolvedValue(conversation(ConversationStatus.ARCHIVED));

      await expect(useCase.sendTemplate(TENANT, 'conv_1', ANA, CHOICE)).rejects.toThrow(ConversationClosedError);
      expect(send).not.toHaveBeenCalled();
    });

    it('cannot write in a conversation someone else holds', async () => {
      conversations.findById.mockResolvedValue(conversation(ConversationStatus.WAITING_HUMAN, 'u_ana'));
      query.detail.mockResolvedValue(detail(new Date(NOW.getTime() - HOUR), { id: 'u_ana', name: 'Ana' }));

      await expect(useCase.sendTemplate(TENANT, 'conv_1', JUAN, CHOICE)).rejects.toThrow(
        new ConversationAssignedToOtherError('Ana'),
      );
      expect(send).not.toHaveBeenCalled();
    });

    it.each([
      ['a name Meta does not have approved', { ...CHOICE, name: 'otra' }],
      ['another language', { ...CHOICE, language: 'en_US' }],
    ])('refuses %s', async (_label, choice) => {
      conversations.findById.mockResolvedValue(conversation(ConversationStatus.OPEN));

      await expect(useCase.sendTemplate(TENANT, 'conv_1', ANA, choice)).rejects.toThrow(TemplateNotAvailableError);
    });

    it('refuses a template the portal cannot send yet', async () => {
      conversations.findById.mockResolvedValue(conversation(ConversationStatus.OPEN));
      templates.listApproved.mockResolvedValue([{ ...TEMPLATE, supported: false }]);

      await expect(useCase.sendTemplate(TENANT, 'conv_1', ANA, CHOICE)).rejects.toThrow(TemplateNotAvailableError);
    });

    it('asks for every variable, a blank one included', async () => {
      conversations.findById.mockResolvedValue(conversation(ConversationStatus.OPEN));

      await expect(
        useCase.sendTemplate(TENANT, 'conv_1', ANA, { ...CHOICE, parameters: { 1: '   ' } }),
      ).rejects.toMatchObject({ code: 'TEMPLATE_PARAMS_MISSING', params: { variables: '1' } });
      expect(send).not.toHaveBeenCalled();
    });

    it('needs the business account id of the channel', async () => {
      conversations.findById.mockResolvedValue(conversation(ConversationStatus.OPEN));
      resolveTenantContext.execute.mockResolvedValue({ ...CONTEXT, credentials: {} });

      await expect(useCase.sendTemplate(TENANT, 'conv_1', ANA, CHOICE)).rejects.toThrow(TemplatesNotConfiguredError);
      expect(templates.listApproved).not.toHaveBeenCalled();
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
