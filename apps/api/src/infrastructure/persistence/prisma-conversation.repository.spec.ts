import { ChannelType, Conversation, ConversationStatus } from '../../domain';
import type { PrismaService } from '../prisma/prisma.service';
import { PrismaConversationRepository } from './prisma-conversation.repository';

const AT = new Date('2026-11-21T10:00:00Z');

function conversation(): Conversation {
  return Conversation.create({
    id: 'conv_1',
    tenantId: 'tenant_A',
    channel: ChannelType.WHATSAPP,
    externalConversationId: '52199',
    contact: { externalId: '52199', displayName: 'Laura' },
    status: ConversationStatus.OPEN,
    lastMessageAt: AT,
  });
}

function prismaMock() {
  return {
    conversation: {
      upsert: jest.fn().mockResolvedValue({}),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
  };
}

describe('PrismaConversationRepository', () => {
  let prisma: ReturnType<typeof prismaMock>;
  let repository: PrismaConversationRepository;

  beforeEach(() => {
    prisma = prismaMock();
    repository = new PrismaConversationRepository(prisma as unknown as PrismaService);
  });

  it('save never writes the assignee (a stale copy must not undo a take)', async () => {
    await repository.save(conversation().assignTo('u1', AT));

    const [args] = prisma.conversation.upsert.mock.calls[0] as [{ update: object; create: object }];
    expect(args.update).not.toHaveProperty('assignedUserId');
    expect(args.update).not.toHaveProperty('assignedAt');
  });

  it('assignIfUnchanged writes status and assignee only while the assignee is still the expected one', async () => {
    const taken = conversation().assignTo('u1', AT);

    await expect(repository.assignIfUnchanged(taken, null)).resolves.toBe(true);

    expect(prisma.conversation.updateMany).toHaveBeenCalledWith({
      where: { id: 'conv_1', tenantId: 'tenant_A', assignedUserId: null },
      data: { status: 'WAITING_HUMAN', assignedUserId: 'u1', assignedAt: AT },
    });
  });

  it('assignIfUnchanged answers false when someone else changed the assignee first', async () => {
    prisma.conversation.updateMany.mockResolvedValue({ count: 0 });

    await expect(repository.assignIfUnchanged(conversation().assignTo('u2', AT), null)).resolves.toBe(false);
  });

  it('save of an existing conversation only moves its last activity and contact name', async () => {
    await repository.save(conversation().transitionTo(ConversationStatus.WAITING_HUMAN));

    const [args] = prisma.conversation.upsert.mock.calls[0] as [{ update: object }];
    expect(args.update).toEqual({ lastMessageAt: AT, contactDisplayName: 'Laura' });
  });

  it('transitionIf writes status and assignee only while the status is still the expected one', async () => {
    const handedOff = conversation().transitionTo(ConversationStatus.WAITING_HUMAN);

    await expect(repository.transitionIf(handedOff, ConversationStatus.OPEN)).resolves.toBe(true);

    expect(prisma.conversation.updateMany).toHaveBeenCalledWith({
      where: { id: 'conv_1', tenantId: 'tenant_A', status: 'OPEN' },
      data: { status: 'WAITING_HUMAN', assignedUserId: null, assignedAt: null },
    });
  });
});
