import type { PrismaService } from '../prisma/prisma.service';
import { PrismaConversationTagRepository } from './prisma-conversation-tag.repository';

type Link = { tagId: string; source: 'USER' | 'BOT' };

function prismaMock(links: Link[] = []) {
  const tx = {
    conversationTagLink: {
      findMany: jest.fn().mockResolvedValue(links),
      deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      createMany: jest.fn().mockResolvedValue({ count: 0 }),
    },
    conversationTagDismissal: {
      createMany: jest.fn().mockResolvedValue({ count: 0 }),
      deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
    },
    conversation: { update: jest.fn().mockResolvedValue({}) },
  };
  const prisma = {
    conversation: { findUnique: jest.fn().mockResolvedValue(null), findMany: jest.fn().mockResolvedValue([]) },
    conversationTag: {
      findMany: jest.fn().mockResolvedValue([]),
      findFirst: jest.fn().mockResolvedValue(null),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    $transaction: jest.fn((run: (client: typeof tx) => Promise<unknown>) => run(tx)),
  };
  return { prisma, tx };
}

function repositoryWith(links: Link[] = []) {
  const mock = prismaMock(links);
  return { ...mock, repository: new PrismaConversationTagRepository(mock.prisma as unknown as PrismaService) };
}

describe('PrismaConversationTagRepository', () => {
  it('lists tags with their description for the bot and how many conversations carry each', async () => {
    const { prisma, repository } = repositoryWith();
    prisma.conversationTag.findMany.mockResolvedValue([
      { id: 't1', name: 'Crédito', color: 'blue', aiDescription: 'Pregunta por cuotas', _count: { links: 7 } },
    ]);

    await expect(repository.list('tenant_A')).resolves.toEqual([
      { id: 't1', name: 'Crédito', color: 'blue', aiDescription: 'Pregunta por cuotas', conversationCount: 7 },
    ]);
    expect(prisma.conversationTag.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ select: expect.objectContaining({ _count: { select: { links: true } } }) }),
    );
  });

  it('lists the conversations of the company with activity since a date, newest first, up to a limit', async () => {
    const { prisma, repository } = repositoryWith();
    const since = new Date('2026-08-30T12:00:00Z');
    prisma.conversation.findMany.mockResolvedValue([{ id: 'c2' }, { id: 'c1' }]);

    await expect(repository.recentConversationIds('tenant_A', since, 500)).resolves.toEqual(['c2', 'c1']);
    expect(prisma.conversation.findMany).toHaveBeenCalledWith({
      where: { tenantId: 'tenant_A', lastMessageAt: { gte: since } },
      orderBy: { lastMessageAt: 'desc' },
      take: 500,
      select: { id: true },
    });
  });

  it('only the tags with a description are offered to the bot', async () => {
    const { prisma, repository } = repositoryWith();

    await repository.listForAutoTagging('tenant_A');

    expect(prisma.conversationTag.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { tenantId: 'tenant_A', aiDescription: { not: null } } }),
    );
  });

  it('an update without a description leaves it as it was', async () => {
    const { prisma, repository } = repositoryWith();
    prisma.conversationTag.findFirst.mockResolvedValue({
      id: 't1',
      name: 'Crédito',
      color: 'green',
      aiDescription: 'Pregunta por cuotas',
    });

    const updated = await repository.update('tenant_A', 't1', { name: 'Crédito', color: 'green' });

    expect(prisma.conversationTag.updateMany).toHaveBeenCalledWith({
      where: { id: 't1', tenantId: 'tenant_A' },
      data: { name: 'Crédito', color: 'green' },
    });
    expect(updated?.aiDescription).toBe('Pregunta por cuotas');
  });

  describe('auto-tagging', () => {
    it('reads when it was last classified and which tags of the bot were taken off', async () => {
      const { prisma, repository } = repositoryWith();
      const at = new Date('2026-11-28T10:00:00Z');
      prisma.conversation.findUnique.mockResolvedValue({ autoTaggedAt: at, tagDismissals: [{ tagId: 'A' }] });

      await expect(repository.autoTagState('conv_1')).resolves.toEqual({ autoTaggedAt: at, dismissedTagIds: ['A'] });
    });

    it('answers nothing for a conversation that is gone', async () => {
      const { repository } = repositoryWith();

      await expect(repository.autoTagState('gone')).resolves.toBeNull();
    });

    it('adds the tags as the bot and records the classification together', async () => {
      const { tx, repository } = repositoryWith();
      const at = new Date('2026-11-28T12:00:00Z');

      await repository.addBotTags('conv_1', ['A', 'B'], at);

      expect(tx.conversationTagLink.createMany).toHaveBeenCalledWith({
        data: [
          { conversationId: 'conv_1', tagId: 'A', source: 'BOT' },
          { conversationId: 'conv_1', tagId: 'B', source: 'BOT' },
        ],
        skipDuplicates: true,
      });
      expect(tx.conversation.update).toHaveBeenCalledWith({ where: { id: 'conv_1' }, data: { autoTaggedAt: at } });
    });

    it('with nothing to add only records the classification', async () => {
      const { tx, repository } = repositoryWith();

      await repository.addBotTags('conv_1', [], new Date());

      expect(tx.conversationTagLink.createMany).not.toHaveBeenCalled();
      expect(tx.conversation.update).toHaveBeenCalled();
    });
  });

  describe('setForConversation', () => {
    it('keeps the origin of the tags that stay and adds the new ones as the user', async () => {
      const { tx, repository } = repositoryWith([
        { tagId: 'A', source: 'BOT' },
        { tagId: 'B', source: 'USER' },
      ]);

      const byBot = await repository.setForConversation('conv_1', ['A', 'C']);

      expect(tx.conversationTagLink.deleteMany).toHaveBeenCalledWith({
        where: { conversationId: 'conv_1', tagId: { in: ['B'] } },
      });
      expect(tx.conversationTagLink.createMany).toHaveBeenCalledWith({
        data: [{ conversationId: 'conv_1', tagId: 'C', source: 'USER' }],
        skipDuplicates: true,
      });
      expect(byBot).toEqual(['A']);
    });

    it('remembers a tag of the bot that a person took off', async () => {
      const { tx, repository } = repositoryWith([{ tagId: 'A', source: 'BOT' }]);

      await repository.setForConversation('conv_1', []);

      expect(tx.conversationTagDismissal.createMany).toHaveBeenCalledWith({
        data: [{ conversationId: 'conv_1', tagId: 'A' }],
        skipDuplicates: true,
      });
    });

    it('remembers any tag a person took off, also one a person put', async () => {
      const { tx, repository } = repositoryWith([
        { tagId: 'A', source: 'BOT' },
        { tagId: 'B', source: 'USER' },
      ]);

      await repository.setForConversation('conv_1', ['A']);

      expect(tx.conversationTagDismissal.createMany).toHaveBeenCalledWith({
        data: [{ conversationId: 'conv_1', tagId: 'B' }],
        skipDuplicates: true,
      });
    });

    it('a tag put back by hand is no longer dismissed', async () => {
      const { tx, repository } = repositoryWith([]);

      await repository.setForConversation('conv_1', ['A']);

      expect(tx.conversationTagDismissal.deleteMany).toHaveBeenCalledWith({
        where: { conversationId: 'conv_1', tagId: { in: ['A'] } },
      });
    });
  });
});
