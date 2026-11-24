import { Prisma } from '@prisma/client';
import { QuickReplyTitleTakenError } from '../../application';
import type { PrismaService } from '../prisma/prisma.service';
import { PrismaQuickReplyRepository } from './prisma-quick-reply.repository';

const ROW = {
  id: 'qr_1',
  tenantId: 'tenant_1',
  title: 'Horarios',
  body: 'De 9 a 18.',
  createdAt: new Date(),
  updatedAt: new Date('2026-11-24T10:00:00Z'),
};

const duplicate = () => new Prisma.PrismaClientKnownRequestError('unique', { code: 'P2002', clientVersion: '5' });

describe('PrismaQuickReplyRepository', () => {
  let prisma: {
    quickReply: Record<'findMany' | 'count' | 'create' | 'updateMany' | 'findUnique' | 'deleteMany', jest.Mock>;
  };
  let repository: PrismaQuickReplyRepository;

  beforeEach(() => {
    prisma = {
      quickReply: {
        findMany: jest.fn().mockResolvedValue([ROW]),
        count: jest.fn().mockResolvedValue(1),
        create: jest.fn().mockResolvedValue(ROW),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        findUnique: jest.fn().mockResolvedValue(ROW),
        deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    };
    repository = new PrismaQuickReplyRepository(prisma as unknown as PrismaService);
  });

  it('lists the company replies by title', async () => {
    await expect(repository.list('tenant_1')).resolves.toEqual([
      { id: 'qr_1', title: 'Horarios', body: 'De 9 a 18.', updatedAt: ROW.updatedAt },
    ]);
    expect(prisma.quickReply.findMany).toHaveBeenCalledWith({
      where: { tenantId: 'tenant_1' },
      orderBy: { title: 'asc' },
    });
  });

  it('turns a repeated title into QuickReplyTitleTakenError, on create and on update', async () => {
    prisma.quickReply.create.mockRejectedValue(duplicate());
    prisma.quickReply.updateMany.mockRejectedValue(duplicate());

    await expect(repository.create('tenant_1', { title: 'Horarios', body: 'x' })).rejects.toThrow(
      QuickReplyTitleTakenError,
    );
    await expect(repository.update('tenant_1', 'qr_2', { title: 'Horarios', body: 'x' })).rejects.toThrow(
      QuickReplyTitleTakenError,
    );
  });

  it('never edits or removes a reply of another company', async () => {
    prisma.quickReply.updateMany.mockResolvedValue({ count: 0 });
    prisma.quickReply.deleteMany.mockResolvedValue({ count: 0 });

    await expect(repository.update('tenant_1', 'qr_other', { title: 'A', body: 'B' })).resolves.toBeNull();
    await expect(repository.remove('tenant_1', 'qr_other')).resolves.toBe(false);
    expect(prisma.quickReply.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'qr_other', tenantId: 'tenant_1' } }),
    );
    expect(prisma.quickReply.deleteMany).toHaveBeenCalledWith({ where: { id: 'qr_other', tenantId: 'tenant_1' } });
  });
});
