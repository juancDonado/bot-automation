import { Injectable } from '@nestjs/common';
import type { AssignmentCandidate, AutoAssignmentQueryPort } from '../../domain';
import { PrismaService } from '../prisma/prisma.service';

/** Events that hand a conversation to someone: what "last got one" counts. */
const GOT_A_CONVERSATION = ['TAKEN', 'TRANSFERRED', 'AUTO_ASSIGNED'] as const;

@Injectable()
export class PrismaAutoAssignmentQuery implements AutoAssignmentQueryPort {
  constructor(private readonly prisma: PrismaService) {}

  async isEnabled(tenantId: string): Promise<boolean> {
    const tenant = await this.prisma.tenant.findUnique({ where: { id: tenantId }, select: { autoAssign: true } });
    return tenant?.autoAssign ?? false;
  }

  async setEnabled(tenantId: string, enabled: boolean): Promise<void> {
    await this.prisma.tenant.update({ where: { id: tenantId }, data: { autoAssign: enabled } });
  }

  async candidates(tenantId: string): Promise<AssignmentCandidate[]> {
    const members = await this.prisma.user.findMany({
      where: {
        tenantId,
        isActive: true,
        isAvailable: true,
        role: { in: ['TENANT_OWNER', 'TENANT_AGENT'] },
      },
      select: { id: true, name: true },
    });
    if (members.length === 0) return [];
    const ids = members.map((member) => member.id);

    const [open, last] = await Promise.all([
      this.prisma.conversation.groupBy({
        by: ['assignedUserId'],
        where: { tenantId, status: 'WAITING_HUMAN', assignedUserId: { in: ids } },
        _count: { _all: true },
      }),
      this.prisma.conversationAssignmentEvent.groupBy({
        by: ['actorUserId'],
        where: { tenantId, actorUserId: { in: ids }, type: { in: [...GOT_A_CONVERSATION] } },
        _max: { createdAt: true },
      }),
    ]);
    const openBy = new Map(open.map((row) => [row.assignedUserId, row._count._all]));
    const lastBy = new Map(last.map((row) => [row.actorUserId, row._max.createdAt]));

    return members.map((member) => ({
      userId: member.id,
      name: member.name,
      openConversations: openBy.get(member.id) ?? 0,
      lastAssignedAt: lastBy.get(member.id) ?? null,
    }));
  }
}
