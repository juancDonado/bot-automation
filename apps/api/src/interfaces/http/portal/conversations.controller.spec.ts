import { BadRequestException } from '@nestjs/common';
import type {
  CountPortalConversationsUseCase,
  GetPortalConversationUseCase,
  ListPortalConversationsUseCase,
  PortalInboxUseCase,
  RequestConversationSummaryUseCase,
  SuggestReplyUseCase,
} from '../../../application';
import type { User } from '../../../domain';
import { ChannelType, ConversationStatus } from '../../../domain';
import { ConversationsController } from './conversations.controller';

describe('ConversationsController', () => {
  let list: { execute: jest.Mock };
  let get: { execute: jest.Mock; contactProfile: jest.Mock };
  let suggest: { execute: jest.Mock };
  let controller: ConversationsController;

  beforeEach(() => {
    list = { execute: jest.fn().mockResolvedValue({ items: [], nextCursor: null }) };
    get = { execute: jest.fn(), contactProfile: jest.fn() };
    suggest = { execute: jest.fn().mockResolvedValue('¡Claro! Te lo cambio hoy.') };
    controller = new ConversationsController(
      list as unknown as ListPortalConversationsUseCase,
      get as unknown as GetPortalConversationUseCase,
      {} as unknown as PortalInboxUseCase,
      {} as unknown as CountPortalConversationsUseCase,
      {} as unknown as RequestConversationSummaryUseCase,
      suggest as unknown as SuggestReplyUseCase,
    );
  });

  const VIEWER = { id: 'u_1', name: 'Vera' } as User;

  it('parses the query: onlyLeads=true becomes a boolean and limit a number', async () => {
    await controller.list(
      'tenant_1',
      { onlyLeads: 'true', limit: '10', status: 'WAITING_HUMAN', channel: 'WHATSAPP', tagId: 'tag_vip' },
      VIEWER,
    );

    expect(list.execute).toHaveBeenCalledWith('tenant_1', {
      tagId: 'tag_vip',
      onlyLeads: true,
      limit: 10,
      status: ConversationStatus.WAITING_HUMAN,
      channel: ChannelType.WHATSAPP,
    });
  });

  it('passes the sort through and rejects an unknown one', async () => {
    await controller.list('tenant_1', { sort: 'oldest' }, VIEWER);
    expect(list.execute).toHaveBeenCalledWith('tenant_1', { sort: 'oldest' });

    await expect(controller.list('tenant_1', { sort: 'name' }, VIEWER)).rejects.toThrow(BadRequestException);
  });

  it('rejects an unknown status with 400', async () => {
    await expect(controller.list('tenant_1', { status: 'FOO' }, VIEWER)).rejects.toThrow(BadRequestException);
  });

  it('serializes dates as ISO strings', async () => {
    list.execute.mockResolvedValue({
      items: [
        {
          id: 'c1',
          channel: ChannelType.WHATSAPP,
          contact: { externalId: '1', displayName: null },
          status: ConversationStatus.OPEN,
          lastMessageAt: new Date('2026-11-12T10:00:00Z'),
          lastMessagePreview: null,
          hasLead: false,
          hasHandoff: false,
          assignee: null,
        },
      ],
      nextCursor: null,
    });

    const body = await controller.list('tenant_1', {}, VIEWER);

    expect(body.conversations[0].lastMessageAt).toBe('2026-11-12T10:00:00.000Z');
  });
  it('returns the AI draft for the reply box', async () => {
    await expect(controller.suggestReply('tenant_1', 'conv_1')).resolves.toEqual({ text: '¡Claro! Te lo cambio hoy.' });
    expect(suggest.execute).toHaveBeenCalledWith('tenant_1', 'conv_1');
  });

  it('serves the contact profile with ISO dates', async () => {
    get.contactProfile.mockResolvedValue({
      contact: { externalId: '52199', displayName: 'Laura' },
      channel: ChannelType.WHATSAPP,
      firstContactAt: new Date('2026-11-01T10:00:00Z'),
      inboundMessages: 2,
      leads: 1,
      latestLead: { toolName: 'registrar_lead', fields: { nombre: 'Laura' }, at: new Date('2026-11-02T10:00:00Z') },
    });

    await expect(controller.contact('tenant_1', 'conv_1')).resolves.toEqual({
      contact: {
        contact: { externalId: '52199', displayName: 'Laura' },
        channel: ChannelType.WHATSAPP,
        firstContactAt: '2026-11-01T10:00:00.000Z',
        inboundMessages: 2,
        leads: 1,
        latestLead: { toolName: 'registrar_lead', fields: { nombre: 'Laura' }, at: '2026-11-02T10:00:00.000Z' },
      },
    });
    expect(get.contactProfile).toHaveBeenCalledWith('tenant_1', 'conv_1');
  });
});

describe('ConversationsController — human inbox', () => {
  const ANA = { id: 'u_ana', name: 'Ana' } as User;
  let list: { execute: jest.Mock };
  let get: { execute: jest.Mock };
  let inbox: { take: jest.Mock; reply: jest.Mock; release: jest.Mock; sendTemplate: jest.Mock };
  let counts: { execute: jest.Mock };
  let summarize: { execute: jest.Mock };
  let controller: ConversationsController;

  beforeEach(() => {
    list = { execute: jest.fn().mockResolvedValue({ items: [], nextCursor: null }) };
    get = { execute: jest.fn() };
    inbox = { take: jest.fn(), reply: jest.fn(), release: jest.fn(), sendTemplate: jest.fn() };
    counts = { execute: jest.fn().mockResolvedValue({ all: 1, unassigned: 0, mine: 0, leads: 0 }) };
    summarize = {
      execute: jest.fn().mockResolvedValue({
        tenantId: 'tenant_1',
        conversationId: 'c1',
        text: 'Quiere cambiar la talla.',
        trigger: 'MANUAL',
        requestedByUserId: 'u_ana',
        requestedByName: 'Ana',
        at: new Date('2026-11-22T12:00:00Z'),
      }),
    };
    controller = new ConversationsController(
      list as unknown as ListPortalConversationsUseCase,
      get as unknown as GetPortalConversationUseCase,
      inbox as unknown as PortalInboxUseCase,
      counts as unknown as CountPortalConversationsUseCase,
      summarize as unknown as RequestConversationSummaryUseCase,
      {} as unknown as SuggestReplyUseCase,
    );
  });

  it('passes the inbox view and who is looking to the list', async () => {
    await controller.list('tenant_1', { view: 'mine' }, ANA);

    expect(list.execute).toHaveBeenCalledWith('tenant_1', { view: 'mine', viewerUserId: 'u_ana' });
  });

  it('counts for the signed-in user', async () => {
    await expect(controller.counts('tenant_1', ANA)).resolves.toEqual({ all: 1, unassigned: 0, mine: 0, leads: 0 });
    expect(counts.execute).toHaveBeenCalledWith('tenant_1', 'u_ana');
  });

  it('sends the chosen template as the signed-in user', async () => {
    inbox.sendTemplate.mockResolvedValue({
      id: 'm1',
      direction: 'OUTBOUND',
      content: { type: 'TEMPLATE', name: 'retomar', language: 'es_CO', parameters: { 1: 'Laura' }, text: 'Hola Laura' },
      deliveryStatus: 'SENT',
      timestamp: new Date('2026-11-25T12:00:00Z'),
    });

    const result = await controller.sendTemplate(
      'tenant_1',
      'c1',
      { name: 'retomar', language: 'es_CO', parameters: { 1: 'Laura' } },
      ANA,
    );

    expect(inbox.sendTemplate).toHaveBeenCalledWith(
      'tenant_1',
      'c1',
      { userId: 'u_ana', name: 'Ana' },
      { name: 'retomar', language: 'es_CO', parameters: { 1: 'Laura' } },
    );
    expect(result.message).toMatchObject({ kind: 'message', sentBy: { name: 'Ana' }, at: '2026-11-25T12:00:00.000Z' });
  });

  it.each([
    ['an extra field', { name: 'retomar', language: 'es_CO', parameters: {}, to: '57300' }],
    ['no name', { name: ' ', language: 'es_CO', parameters: {} }],
    ['a value that is not text', { name: 'retomar', language: 'es_CO', parameters: { 1: 5 } }],
  ])('rejects a template with %s', async (_label, body) => {
    await expect(controller.sendTemplate('tenant_1', 'c1', body, ANA)).rejects.toThrow(BadRequestException);
    expect(inbox.sendTemplate).not.toHaveBeenCalled();
  });

  it('rejects a blank reply with 400', async () => {
    await expect(controller.reply('tenant_1', 'c1', { text: '   ' }, ANA)).rejects.toThrow(BadRequestException);
    expect(inbox.reply).not.toHaveBeenCalled();
  });

  it('takes the conversation as the signed-in user', async () => {
    inbox.take.mockResolvedValue({
      summary: {
        id: 'c1',
        channel: ChannelType.WHATSAPP,
        contact: { externalId: '1', displayName: null },
        status: ConversationStatus.WAITING_HUMAN,
        lastMessageAt: new Date('2026-11-12T10:00:00Z'),
        lastMessagePreview: null,
        hasLead: false,
        hasHandoff: false,
        assignee: { id: 'u_ana', name: 'Ana' },
      },
      timeline: [],
      replyWindowEndsAt: new Date('2026-11-13T10:00:00Z'),
      aiSummary: null,
    });

    const body = await controller.take('tenant_1', 'c1', ANA);

    expect(inbox.take).toHaveBeenCalledWith('tenant_1', 'c1', { userId: 'u_ana', name: 'Ana' });
    expect(body.conversation.replyWindowEndsAt).toBe('2026-11-13T10:00:00.000Z');
  });

  it('asks for a summary in the name of the signed-in user', async () => {
    const body = await controller.summarize('tenant_1', 'c1', ANA);

    expect(summarize.execute).toHaveBeenCalledWith('tenant_1', 'c1', { userId: 'u_ana', name: 'Ana' });
    expect(body).toEqual({
      summary: {
        text: 'Quiere cambiar la talla.',
        trigger: 'MANUAL',
        requestedByName: 'Ana',
        at: '2026-11-22T12:00:00.000Z',
      },
    });
  });
});
