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
  };
  const prisma = {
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
  it('lists tags with their description for the bot', async () => {
    const { prisma, repository } = repositoryWith();
    prisma.conversationTag.findMany.mockResolvedValue([
      { id: 't1', name: 'Crédito', color: 'blue', aiDescription: 'Pregunta por cuotas' },
    ]);

    await expect(repository.list('tenant_A')).resolves.toEqual([
      { id: 't1', name: 'Crédito', color: 'blue', aiDescription: 'Pregunta por cuotas' },
    ]);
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
      expect(tx.conversationTagDismissal.createMany).not.toHaveBeenCalled();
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

    it('a tag put back by hand is no longer dismissed', async () => {
      const { tx, repository } = repositoryWith([]);

      await repository.setForConversation('conv_1', ['A']);

      expect(tx.conversationTagDismissal.deleteMany).toHaveBeenCalledWith({
        where: { conversationId: 'conv_1', tagId: { in: ['A'] } },
      });
    });
  });
});
