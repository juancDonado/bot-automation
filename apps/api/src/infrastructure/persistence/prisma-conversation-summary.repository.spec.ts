import type { PrismaService } from '../prisma/prisma.service';
import { PrismaConversationSummaryRepository } from './prisma-conversation-summary.repository';

const AT = new Date('2026-11-22T10:00:00Z');

function prismaMock() {
  return {
    conversationSummary: {
      create: jest.fn().mockResolvedValue({}),
      findFirst: jest.fn().mockResolvedValue(null),
    },
  };
}

describe('PrismaConversationSummaryRepository', () => {
  let prisma: ReturnType<typeof prismaMock>;
  let repository: PrismaConversationSummaryRepository;

  beforeEach(() => {
    prisma = prismaMock();
    repository = new PrismaConversationSummaryRepository(prisma as unknown as PrismaService);
  });

  it('reads the newest summary of the conversation, scoped by tenant', async () => {
    prisma.conversationSummary.findFirst.mockResolvedValue({
      id: 's1',
      tenantId: 'tenant_A',
      conversationId: 'conv_1',
      text: 'Quiere cambiar la talla.',
      trigger: 'MANUAL',
      requestedByUserId: 'u_ana',
      requestedByName: 'Ana',
      createdAt: AT,
    });

    await expect(repository.latest('tenant_A', 'conv_1')).resolves.toEqual({
      tenantId: 'tenant_A',
      conversationId: 'conv_1',
      text: 'Quiere cambiar la talla.',
      trigger: 'MANUAL',
      requestedByUserId: 'u_ana',
      requestedByName: 'Ana',
      at: AT,
    });
    expect(prisma.conversationSummary.findFirst).toHaveBeenCalledWith({
      where: { tenantId: 'tenant_A', conversationId: 'conv_1' },
      orderBy: { createdAt: 'desc' },
    });
  });

  it('has no summary when none was made', async () => {
    await expect(repository.latest('tenant_A', 'conv_1')).resolves.toBeNull();
  });

  it('stores a summary with who asked for it', async () => {
    await repository.save({
      tenantId: 'tenant_A',
      conversationId: 'conv_1',
      text: 'Resumen',
      trigger: 'HANDOFF',
      requestedByUserId: null,
      requestedByName: null,
      at: AT,
    });

    expect(prisma.conversationSummary.create).toHaveBeenCalledWith({
      data: {
        tenantId: 'tenant_A',
        conversationId: 'conv_1',
        text: 'Resumen',
        trigger: 'HANDOFF',
        requestedByUserId: null,
        requestedByName: null,
        createdAt: AT,
      },
    });
  });
});
