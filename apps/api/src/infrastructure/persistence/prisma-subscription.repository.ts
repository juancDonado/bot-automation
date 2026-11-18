import { Injectable } from '@nestjs/common';
import type { SubscriptionPayment, TenantSubscription as PrismaTenantSubscription } from '@prisma/client';
import type {
  Payment,
  PaymentInput,
  SubscriptionInput,
  SubscriptionRepositoryPort,
  TenantSubscription,
} from '../../domain';
import { PrismaService } from '../prisma/prisma.service';

const WITH_PLAN = { plan: { select: { name: true } } } as const;

function toSubscription(row: PrismaTenantSubscription & { plan: { name: string } }): TenantSubscription {
  return {
    tenantId: row.tenantId,
    planId: row.planId,
    planName: row.plan.name,
    startsAt: row.startsAt,
    expiresAt: row.expiresAt,
    notes: row.notes,
  };
}

function toPayment(row: SubscriptionPayment): Payment {
  return {
    id: row.id,
    tenantId: row.tenantId,
    amount: row.amount.toFixed(2),
    currency: row.currency,
    paidAt: row.paidAt,
    periodFrom: row.periodFrom,
    periodTo: row.periodTo,
    note: row.note,
    recordedByUserId: row.recordedByUserId,
    createdAt: row.createdAt,
  };
}

@Injectable()
export class PrismaSubscriptionRepository implements SubscriptionRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async find(tenantId: string): Promise<TenantSubscription | null> {
    const row = await this.prisma.tenantSubscription.findUnique({ where: { tenantId }, include: WITH_PLAN });
    return row ? toSubscription(row) : null;
  }

  async upsert(tenantId: string, input: SubscriptionInput): Promise<TenantSubscription> {
    const row = await this.prisma.tenantSubscription.upsert({
      where: { tenantId },
      create: { ...input, tenantId },
      update: input,
      include: WITH_PLAN,
    });
    return toSubscription(row);
  }

  async listPayments(tenantId: string): Promise<readonly Payment[]> {
    const rows = await this.prisma.subscriptionPayment.findMany({
      where: { tenantId },
      orderBy: [{ paidAt: 'desc' }, { createdAt: 'desc' }],
    });
    return rows.map(toPayment);
  }

  async recordPayment(
    tenantId: string,
    payment: PaymentInput,
    recordedByUserId: string,
    expiresAt: Date,
  ): Promise<Payment> {
    const [row] = await this.prisma.$transaction([
      this.prisma.subscriptionPayment.create({ data: { ...payment, tenantId, recordedByUserId } }),
      this.prisma.tenantSubscription.update({ where: { tenantId }, data: { expiresAt } }),
    ]);
    return toPayment(row);
  }

  async findActiveTenantsExpiredBefore(expiredBefore: Date): Promise<readonly TenantSubscription[]> {
    const rows = await this.prisma.tenantSubscription.findMany({
      where: { expiresAt: { lt: expiredBefore }, tenant: { isActive: true } },
      include: WITH_PLAN,
    });
    return rows.map(toSubscription);
  }
}
