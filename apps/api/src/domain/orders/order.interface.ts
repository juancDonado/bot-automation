import type { OrderStatus } from './order-status.enum';

/**
 * Plain read model, not an entity with behavior — nothing in the domain
 * transitions an order's status yet, it's only looked up for the AI tool.
 * Promote to a class with invariants if/when order mutation logic lands.
 */
export interface Order {
  readonly id: string;
  readonly tenantId: string;
  readonly orderCode: string;
  readonly status: OrderStatus;
  readonly customerName?: string;
  readonly total?: number;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}
