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
  };
}

function prismaMock() {
  return {
    conversation: { findMany: jest.fn().mockResolvedValue([]), findFirst: jest.fn().mockResolvedValue(null) },
    message: { findMany: jest.fn().mockResolvedValue([]) },
    aiToolExecutionLog: { findMany: jest.fn().mockResolvedValue([]) },
    conversationHandoff: { findMany: jest.fn().mockResolvedValue([]) },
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
    prisma.conversationHandoff.findMany.mockResolvedValue([{ createdAt: at(2) }]);

    const detail = await query.detail('tenant_A', 'conv_1');

    expect(detail?.timeline.map((item) => item.kind)).toEqual(['message', 'tool', 'handoff', 'message']);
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
    expect(messagePreview({ type: 'IMAGE', mediaUrl: 'u', mimeType: 'image/png', caption: 'foto' })).toBe('foto');
    expect(messagePreview({ type: 'AUDIO', mediaUrl: 'u', mimeType: 'audio/ogg' })).toBe('[AUDIO]');
  });
});
