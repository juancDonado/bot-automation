import type { Order as PrismaOrder } from '@prisma/client';
import type { Order } from '../../../domain';
import { toDomainOrderStatus } from './enum.mapper';

export function toDomainOrder(row: PrismaOrder): Order {
  return {
    id: row.id,
    tenantId: row.tenantId,
    orderCode: row.orderCode,
    status: toDomainOrderStatus(row.status),
    customerName: row.customerName ?? undefined,
    total: row.total ? row.total.toNumber() : undefined,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}
