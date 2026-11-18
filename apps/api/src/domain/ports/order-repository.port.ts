import type { Order } from '../orders/order.interface';

export interface OrderRepositoryPort {
  findByCode(tenantId: string, orderCode: string): Promise<Order | null>;
}
