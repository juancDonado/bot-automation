import { ConversationStatus, messagePreview } from '../../domain';
import type { PrismaService } from '../prisma/prisma.service';
import {
  MAX_TIMELINE_MESSAGES,
  decodeConversationCursor,
  encodeConversationCursor,
  PrismaPortalConversationQuery,
} from './prisma-portal-conversation.query';

const T0 = new Date('2026-11-12T10:00:00Z');
const at = (seconds: number): Date => new Date(T0.getTime() + seconds * 1000);

function conversationRow(id: string, lastMessageAt = T0) {
  return {
    id,
    tenantId: 'tenant_A',
    channel: 'WHATSAPP',
    externalConversationId: '52199',
    contactExternalId: '52199',
    contactDisplayName: 'Laura Gómez',
    status: 'OPEN',
    lastMessageAt,
    createdAt: T0,
    updatedAt: T0,
    messages: [{ content: { type: 'TEXT', text: 'hola' } }],
    assignedUser: null as { id: string; name: string } | null,
    tagLinks: [] as {
      source: string;
      tag: { id: string; name: string; color: string; aiDescription: string | null };
    }[],
    pipelineStageId: null as string | null,
    dealValue: null as { toFixed: (digits: number) => string } | null,
    stageChangedAt: null as Date | null,
    lossReason: null as string | null,
    lossNote: null as string | null,
  };
}

function prismaMock() {
  return {
    conversation: {
      findMany: jest.fn().mockResolvedValue([]),
      findFirst: jest.fn().mockResolvedValue(null),
      count: jest.fn().mockResolvedValue(0),
      groupBy: jest.fn().mockResolvedValue([]),
    },
    message: {
      findMany: jest.fn().mockResolvedValue([]),
      findFirst: jest.fn().mockResolvedValue(null),
      count: jest.fn().mockResolvedValue(0),
    },
    aiToolExecutionLog: { findMany: jest.fn().mockResolvedValue([]) },
    conversationHandoff: { findMany: jest.fn().mockResolvedValue([]) },
    conversationAssignmentEvent: { findMany: jest.fn().mockResolvedValue([]) },
    conversationStageEvent: { findMany: jest.fn().mockResolvedValue([]) },
    conversationSummary: { findFirst: jest.fn().mockResolvedValue(null) },
    $queryRaw: jest.fn().mockResolvedValue([{ leads: 0 }]),
  };
}

describe('PrismaPortalConversationQuery', () => {
  let prisma: ReturnType<typeof prismaMock>;
  let query: PrismaPortalConversationQuery;

  beforeEach(() => {
    prisma = prismaMock();
    query = new PrismaPortalConversationQuery(prisma as unknown as PrismaService);
  });

  it('answers null for a conversation id of another tenant (queries by id AND tenantId)', async () => {
    await expect(query.detail('tenant_A', 'conv_of_B')).resolves.toBeNull();

    expect(prisma.conversation.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'conv_of_B', tenantId: 'tenant_A' } }),
    );
    expect(prisma.message.findMany).not.toHaveBeenCalled();
  });

  it('scopes the list by tenant', async () => {
    await query.list('tenant_A', { limit: 20 });

    const [args] = prisma.conversation.findMany.mock.calls[0] as [{ where: { AND: unknown[] } }];
    expect(args.where.AND).toContainEqual({ tenantId: 'tenant_A' });
  });

  it('merges messages, tool runs and hand-offs into one timeline ordered by time', async () => {
    prisma.conversation.findFirst.mockResolvedValue(conversationRow('conv_1'));
    prisma.message.findMany.mockResolvedValue([
      {
        id: 'm1',
        direction: 'INBOUND',
        content: { type: 'TEXT', text: 'hola' },
        deliveryStatus: 'SENT',
        createdAt: at(0),
      },
      {
        id: 'm2',
        direction: 'OUTBOUND',
        content: { type: 'TEXT', text: 'listo' },
        deliveryStatus: 'SENT',
        createdAt: at(3),
      },
    ]);
    prisma.aiToolExecutionLog.findMany.mockResolvedValue([
      { toolName: 'registrar_lead', succeeded: true, countedAsLead: true, createdAt: at(1) },
    ]);
    prisma.conversationHandoff.findMany.mockResolvedValue([
      { reason: 'Quiere hablar con una persona', createdAt: at(2) },
    ]);

    const detail = await query.detail('tenant_A', 'conv_1');

    expect(detail?.timeline.map((item) => item.kind)).toEqual(['message', 'tool', 'handoff', 'message']);
    expect(detail?.timeline[2]).toEqual({ kind: 'handoff', reason: 'Quiere hablar con una persona', at: at(2) });
    expect(detail?.summary).toMatchObject({ id: 'conv_1', hasLead: true, hasHandoff: true });
    expect(prisma.message.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { conversationId: 'conv_1', tenantId: 'tenant_A' } }),
    );
  });

  it('a long conversation shows its newest messages, and no event older than them', async () => {
    prisma.conversation.findFirst.mockResolvedValue(conversationRow('conv_1'));
    // The database answers newest first (orderBy desc): seconds 1000, 999, ... 501.
    prisma.message.findMany.mockResolvedValue(
      Array.from({ length: MAX_TIMELINE_MESSAGES }, (_, i) => ({
        id: `m${1000 - i}`,
        direction: 'INBOUND',
        content: { type: 'TEXT', text: 'hola' },
        deliveryStatus: 'SENT',
        createdAt: at(1000 - i),
      })),
    );
    prisma.aiToolExecutionLog.findMany.mockResolvedValue([
      { toolName: 'registrar_lead', succeeded: true, countedAsLead: true, createdAt: at(10) },
      { toolName: 'registrar_lead', succeeded: true, countedAsLead: true, createdAt: at(800) },
    ]);

    const detail = await query.detail('tenant_A', 'conv_1');

    expect(prisma.message.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ orderBy: { createdAt: 'desc' }, take: MAX_TIMELINE_MESSAGES }),
    );
    const timeline = detail?.timeline ?? [];
    expect(timeline[0]).toMatchObject({ kind: 'message', at: at(501) });
    expect(timeline[timeline.length - 1]).toMatchObject({ kind: 'message', at: at(1000) });
    expect(timeline.filter((item) => item.kind === 'tool').map((item) => item.at)).toEqual([at(800)]);
    expect(detail?.summary.hasLead).toBe(true);
  });

  it('returns a next cursor only when there is another page', async () => {
    prisma.conversation.findMany.mockResolvedValue([
      conversationRow('c3', at(30)),
      conversationRow('c2', at(20)),
      conversationRow('c1', at(10)),
    ]);

    const page = await query.list('tenant_A', { limit: 2 });

    expect(page.items.map((item) => item.id)).toEqual(['c3', 'c2']);
    expect(decodeConversationCursor(page.nextCursor ?? '')).toEqual({ lastMessageAt: at(20), id: 'c2' });
  });

  it('lists the oldest first when asked, and pages forward from the cursor', async () => {
    const cursor = encodeConversationCursor({ lastMessageAt: at(20), id: 'c2' });

    await query.list('tenant_A', { limit: 2, sort: 'oldest', cursor });

    const [args] = prisma.conversation.findMany.mock.calls[0] as [{ where: { AND: unknown[] }; orderBy: unknown }];
    expect(args.orderBy).toEqual([{ lastMessageAt: 'asc' }, { id: 'asc' }]);
    expect(args.where.AND).toContainEqual({
      OR: [{ lastMessageAt: { gt: at(20) } }, { lastMessageAt: at(20), id: { gt: 'c2' } }],
    });
  });

  it('maps a summary with the last message preview and status', async () => {
    prisma.conversation.findMany.mockResolvedValue([conversationRow('c1')]);

    const page = await query.list('tenant_A', { limit: 20 });

    expect(page.items[0]).toMatchObject({
      id: 'c1',
      status: ConversationStatus.OPEN,
      contact: { externalId: '52199', displayName: 'Laura Gómez' },
      lastMessagePreview: 'hola',
    });
    expect(page.nextCursor).toBeNull();
  });
});

describe('conversation cursor', () => {
  it('round-trips and rejects garbage', () => {
    expect(decodeConversationCursor(encodeConversationCursor({ lastMessageAt: T0, id: 'c1' }))).toEqual({
      lastMessageAt: T0,
      id: 'c1',
    });
    expect(decodeConversationCursor('garbage')).toBeNull();
  });
});

describe('messagePreview', () => {
  it('uses the text, a caption or a placeholder', () => {
    expect(messagePreview({ type: 'TEXT', text: 'hola' })).toBe('hola');
    expect(
      messagePreview({
        type: 'TEMPLATE',
        name: 'retomar',
        language: 'es_CO',
        parameters: { 1: 'Ana' },
        text: 'Hola Ana',
      }),
    ).toBe('Hola Ana');
    expect(messagePreview({ type: 'IMAGE', mediaUrl: 'u', mimeType: 'image/png', caption: 'foto' })).toBe('foto');
    expect(messagePreview({ type: 'AUDIO', mediaUrl: 'u', mimeType: 'audio/ogg' })).toBe('[AUDIO]');
  });
});

describe('PrismaPortalConversationQuery — human inbox', () => {
  let prisma: ReturnType<typeof prismaMock>;
  let query: PrismaPortalConversationQuery;

  beforeEach(() => {
    prisma = prismaMock();
    query = new PrismaPortalConversationQuery(prisma as unknown as PrismaService);
  });

  function listWhere(): unknown[] {
    const [args] = prisma.conversation.findMany.mock.calls[0] as [{ where: { AND: unknown[] } }];
    return args.where.AND;
  }

  it('the unassigned view keeps conversations waiting for a person with nobody on them', async () => {
    await query.list('tenant_A', { limit: 20, view: 'unassigned', viewerUserId: 'u1' });

    expect(listWhere()).toContainEqual({ status: 'WAITING_HUMAN', assignedUserId: null });
  });

  it('the mine view keeps the conversations assigned to whoever looks', async () => {
    await query.list('tenant_A', { limit: 20, view: 'mine', viewerUserId: 'u1' });

    expect(listWhere()).toContainEqual({ status: 'WAITING_HUMAN', assignedUserId: 'u1' });
  });

  it('a summary names its assignee, or null when nobody (or a deleted user) holds it', async () => {
    prisma.conversation.findMany.mockResolvedValue([
      { ...conversationRow('c1'), assignedUser: { id: 'u1', name: 'Ana' } },
      conversationRow('c2'),
    ]);

    const page = await query.list('tenant_A', { limit: 20 });

    expect(page.items.map((item) => item.assignee)).toEqual([{ id: 'u1', name: 'Ana' }, null]);
  });

  it('the tag filter keeps only the conversations carrying that tag', async () => {
    await query.list('tenant_A', { limit: 20, tagId: 'tag_1' });

    expect(listWhere()).toContainEqual({ tagLinks: { some: { tagId: 'tag_1' } } });
  });

  it('a summary lists its tags with who put them, falling back to gray for an unknown color', async () => {
    prisma.conversation.findMany.mockResolvedValue([
      {
        ...conversationRow('c1'),
        tagLinks: [
          { source: 'BOT', tag: { id: 't1', name: 'VIP', color: 'green', aiDescription: 'Compra seguido' } },
          { source: 'USER', tag: { id: 't2', name: 'Legacy', color: 'chartreuse', aiDescription: null } },
        ],
      },
    ]);

    const page = await query.list('tenant_A', { limit: 20 });

    expect(page.items[0]?.tags).toEqual([
      { id: 't1', name: 'VIP', color: 'green', aiDescription: 'Compra seguido', byBot: true },
      { id: 't2', name: 'Legacy', color: 'gray', aiDescription: null, byBot: false },
    ]);
  });

  it('the reply window ends 24 h after the last message of the customer', async () => {
    prisma.conversation.findFirst.mockResolvedValue(conversationRow('conv_1'));
    prisma.message.findFirst.mockResolvedValue({ createdAt: at(0) });

    const detail = await query.detail('tenant_A', 'conv_1');

    expect(prisma.message.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { conversationId: 'conv_1', tenantId: 'tenant_A', direction: 'INBOUND' } }),
    );
    expect(detail?.replyWindowEndsAt).toEqual(new Date(at(0).getTime() + 24 * 60 * 60 * 1000));
  });

  it('has no reply window when the customer never wrote', async () => {
    prisma.conversation.findFirst.mockResolvedValue(conversationRow('conv_1'));

    expect((await query.detail('tenant_A', 'conv_1'))?.replyWindowEndsAt).toBeNull();
  });

  it('shows assignment marks in the timeline and who wrote each human message', async () => {
    prisma.conversation.findFirst.mockResolvedValue(conversationRow('conv_1'));
    prisma.message.findMany.mockResolvedValue([
      {
        id: 'm2',
        direction: 'OUTBOUND',
        content: { type: 'TEXT', text: 'te ayudo' },
        deliveryStatus: 'SENT',
        sentByName: 'Ana',
        createdAt: at(10),
      },
      {
        id: 'm1',
        direction: 'OUTBOUND',
        content: { type: 'TEXT', text: 'soy el bot' },
        deliveryStatus: 'SENT',
        sentByName: null,
        createdAt: at(0),
      },
    ]);
    prisma.conversationAssignmentEvent.findMany.mockResolvedValue([
      { type: 'TRANSFERRED', actorName: 'Juan', fromName: 'Ana', createdAt: at(5) },
    ]);

    const detail = await query.detail('tenant_A', 'conv_1');

    expect(detail?.timeline).toEqual([
      expect.objectContaining({ kind: 'message', id: 'm1', sentBy: null }),
      { kind: 'assignment', type: 'TRANSFERRED', actorName: 'Juan', fromName: 'Ana', at: at(5) },
      expect.objectContaining({ kind: 'message', id: 'm2', sentBy: { name: 'Ana' } }),
    ]);
  });

  it('counts all, unassigned, mine and leads for the viewer', async () => {
    prisma.conversation.count.mockResolvedValueOnce(128).mockResolvedValueOnce(3).mockResolvedValueOnce(2);
    prisma.$queryRaw.mockResolvedValue([{ leads: 2 }]);

    await expect(query.counts('tenant_A', 'u1')).resolves.toEqual({ all: 128, unassigned: 3, mine: 2, leads: 2 });
    expect(prisma.aiToolExecutionLog.findMany).not.toHaveBeenCalled();
    expect(prisma.conversation.count).toHaveBeenCalledWith({
      where: { tenantId: 'tenant_A', status: 'WAITING_HUMAN', assignedUserId: null },
    });
    expect(prisma.conversation.count).toHaveBeenCalledWith({
      where: { tenantId: 'tenant_A', status: 'WAITING_HUMAN', assignedUserId: 'u1' },
    });
  });

  it('brings the newest AI summary with the detail', async () => {
    prisma.conversation.findFirst.mockResolvedValue(conversationRow('conv_1'));
    prisma.conversationSummary.findFirst.mockResolvedValue({
      tenantId: 'tenant_A',
      conversationId: 'conv_1',
      text: 'Quiere cambiar la talla.',
      trigger: 'MANUAL',
      requestedByUserId: 'u_ana',
      requestedByName: 'Ana',
      createdAt: at(9),
    });

    const detail = await query.detail('tenant_A', 'conv_1');

    expect(prisma.conversationSummary.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { tenantId: 'tenant_A', conversationId: 'conv_1' } }),
    );
    expect(detail?.aiSummary).toEqual({
      tenantId: 'tenant_A',
      conversationId: 'conv_1',
      text: 'Quiere cambiar la talla.',
      trigger: 'MANUAL',
      requestedByUserId: 'u_ana',
      requestedByName: 'Ana',
      at: at(9),
    });
  });
});

describe('PrismaPortalConversationQuery — contact profile', () => {
  let prisma: ReturnType<typeof prismaMock>;
  let query: PrismaPortalConversationQuery;

  beforeEach(() => {
    prisma = prismaMock();
    query = new PrismaPortalConversationQuery(prisma as unknown as PrismaService);
  });

  it('answers null for a conversation of another tenant', async () => {
    await expect(query.contactProfile('tenant_A', 'conv_x')).resolves.toBeNull();
    expect(prisma.conversation.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'conv_x', tenantId: 'tenant_A' } }),
    );
  });

  it('brings first contact, customer messages and the data of the newest lead as text fields', async () => {
    prisma.conversation.findFirst.mockResolvedValue(conversationRow('conv_1'));
    prisma.message.count.mockResolvedValue(4);
    prisma.aiToolExecutionLog.findMany.mockResolvedValue([
      {
        toolName: 'registrar_lead',
        arguments: { nombre: 'Laura', presupuesto: 1200, urgente: true, extra: { zona: 'norte' }, vacio: null },
        createdAt: at(30),
      },
      { toolName: 'registrar_lead', arguments: { nombre: 'Laura G' }, createdAt: at(10) },
    ]);

    const profile = await query.contactProfile('tenant_A', 'conv_1');

    expect(profile).toEqual({
      contact: { externalId: '52199', displayName: 'Laura Gómez' },
      channel: 'WHATSAPP',
      firstContactAt: T0,
      inboundMessages: 4,
      leads: 2,
      latestLead: {
        toolName: 'registrar_lead',
        fields: { nombre: 'Laura', presupuesto: '1200', urgente: 'sí', extra: '{"zona":"norte"}' },
        at: at(30),
      },
    });
    expect(prisma.message.count).toHaveBeenCalledWith({
      where: { tenantId: 'tenant_A', conversationId: 'conv_1', direction: 'INBOUND' },
    });
    expect(prisma.aiToolExecutionLog.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { tenantId: 'tenant_A', conversationId: 'conv_1', countedAsLead: true },
        orderBy: { createdAt: 'desc' },
      }),
    );
  });

  it('has no lead data when no tool counted as lead', async () => {
    prisma.conversation.findFirst.mockResolvedValue(conversationRow('conv_1'));

    const profile = await query.contactProfile('tenant_A', 'conv_1');

    expect(profile).toMatchObject({ leads: 0, latestLead: null });
  });
});

describe('PrismaPortalConversationQuery — pipeline', () => {
  let prisma: ReturnType<typeof prismaMock>;
  let query: PrismaPortalConversationQuery;
  const decimal = (value: string) => ({ toFixed: () => value });

  beforeEach(() => {
    prisma = prismaMock();
    query = new PrismaPortalConversationQuery(prisma as unknown as PrismaService);
  });

  it('a summary says its stage and deal value, or null outside the pipeline', async () => {
    prisma.conversation.findMany.mockResolvedValue([
      { ...conversationRow('c1'), pipelineStageId: 'st_new', dealValue: decimal('1200.00'), stageChangedAt: T0 },
      conversationRow('c2'),
    ]);

    const page = await query.list('tenant_A', { limit: 20 });

    expect(page.items.map((item) => item.pipeline)).toEqual([
      { stageId: 'st_new', dealValue: '1200.00', stageChangedAt: T0, lossReason: null, lossNote: null },
      null,
    ]);
  });

  it('shows stage moves in the timeline, by the bot or a person, and taken out of the pipeline', async () => {
    prisma.conversation.findFirst.mockResolvedValue(conversationRow('conv_1'));
    prisma.conversationStageEvent.findMany.mockResolvedValue([
      { toStageName: null, toStagePreset: 'new', toStageKind: 'OPEN', actorName: null, createdAt: at(10) },
      { toStageName: 'Cotización', toStagePreset: null, toStageKind: 'OPEN', actorName: 'Ana', createdAt: at(20) },
      { toStageName: null, toStagePreset: null, toStageKind: null, actorName: 'Ana', createdAt: at(30) },
    ]);

    const detail = await query.detail('tenant_A', 'conv_1');

    expect(detail?.timeline.filter((item) => item.kind === 'stage')).toEqual([
      { kind: 'stage', toStage: { name: null, preset: 'new', kind: 'OPEN' }, actorName: null, at: at(10) },
      { kind: 'stage', toStage: { name: 'Cotización', preset: null, kind: 'OPEN' }, actorName: 'Ana', at: at(20) },
      { kind: 'stage', toStage: null, actorName: 'Ana', at: at(30) },
    ]);
  });

  it('says why a deal was lost, in its summary and in its chat mark', async () => {
    prisma.conversation.findFirst.mockResolvedValue({
      ...conversationRow('conv_1'),
      pipelineStageId: 'st_lost',
      stageChangedAt: T0,
      lossReason: 'PRICE',
      lossNote: 'Muy caro',
    });
    prisma.conversationStageEvent.findMany.mockResolvedValue([
      {
        toStageName: null,
        toStagePreset: 'lost',
        toStageKind: 'LOST',
        lossReason: 'PRICE',
        actorName: 'Ana',
        createdAt: at(10),
      },
    ]);

    const detail = await query.detail('tenant_A', 'conv_1');

    expect(detail?.summary.pipeline).toMatchObject({ lossReason: 'PRICE', lossNote: 'Muy caro' });
    expect(detail?.timeline.find((item) => item.kind === 'stage')).toMatchObject({ lossReason: 'PRICE' });
  });

  it('builds one board column per stage with its count, total and newest cards', async () => {
    prisma.conversation.groupBy.mockResolvedValue([
      { pipelineStageId: 'st_new', _count: { _all: 3 }, _sum: { dealValue: decimal('500.00') } },
    ]);
    prisma.conversation.findMany.mockImplementation(({ where }: { where: { AND: { pipelineStageId?: string }[] } }) =>
      Promise.resolve(
        where.AND.some((part) => part.pipelineStageId === 'st_new')
          ? [{ ...conversationRow('c1'), pipelineStageId: 'st_new', stageChangedAt: T0 }]
          : [],
      ),
    );
    const since = at(-3600);

    const columns = await query.pipelineBoard(
      'tenant_A',
      [
        { stageId: 'st_new', closedSince: null },
        { stageId: 'st_won', closedSince: since },
      ],
      { tagId: 'tag_vip' },
    );

    expect(
      columns.map(({ stageId, count, totalValue, conversations }) => [
        stageId,
        count,
        totalValue,
        conversations.length,
      ]),
    ).toEqual([
      ['st_new', 3, '500.00', 1],
      ['st_won', 0, '0.00', 0],
    ]);
    const [wonArgs] = prisma.conversation.findMany.mock.calls[1] as [{ where: { AND: unknown[] } }];
    expect(wonArgs.where.AND).toEqual([
      { tenantId: 'tenant_A' },
      { tagLinks: { some: { tagId: 'tag_vip' } } },
      { pipelineStageId: 'st_won' },
      { stageChangedAt: { gte: since } },
    ]);
  });
});
