import { Injectable } from '@nestjs/common';
import type { Order, OrderRepositoryPort } from '../../domain';
import { PrismaService } from '../prisma/prisma.service';
import { toDomainOrder } from './mappers/order.mapper';

@Injectable()
export class PrismaOrderRepository implements OrderRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async findByCode(tenantId: string, orderCode: string): Promise<Order | null> {
    const row = await this.prisma.order.findUnique({
      where: { tenantId_orderCode: { tenantId, orderCode } },
    });
    return row ? toDomainOrder(row) : null;
  }
}
