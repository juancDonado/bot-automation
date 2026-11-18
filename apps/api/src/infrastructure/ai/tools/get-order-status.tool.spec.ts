import type { AIToolCall, AIToolExecutionContext, Order, OrderRepositoryPort } from '../../../domain';
import { ChannelType, OrderStatus } from '../../../domain';
import { GetOrderStatusTool, isPlausibleOrderCode } from './get-order-status.tool';

const CONTEXT: AIToolExecutionContext = {
  tenantId: 'tenant_1',
  conversationId: 'conv_1',
  channel: ChannelType.WHATSAPP,
  contact: { externalId: '5215500000000' },
  inboundExternalMessageId: 'wamid.in1',
};

function call(args: Record<string, unknown>): AIToolCall {
  return { id: 'call_1', name: 'get_order_status', arguments: args };
}

describe('isPlausibleOrderCode', () => {
  it.each(['ORD-1234', 'ord-99', ' ORD-1234 ', 'A1B2C3'])('accepts %j', (code) => {
    expect(isPlausibleOrderCode(code)).toBe(true);
  });

  it.each([undefined, null, 42, '', 'None', 'unknown', 'No se proporcionó el código de pedido', 'ORD 1234', 'ORD-'])(
    'rejects %j (missing, placeholder or sentence)',
    (value) => {
      expect(isPlausibleOrderCode(value)).toBe(false);
    },
  );
});

describe('GetOrderStatusTool', () => {
  let repository: jest.Mocked<OrderRepositoryPort>;
  let tool: GetOrderStatusTool;

  beforeEach(() => {
    repository = { findByCode: jest.fn() };
    tool = new GetOrderStatusTool(repository);
  });

  it('looks the order up within the tenant and returns its status', async () => {
    const order: Order = {
      id: 'order_1',
      createdAt: new Date('2026-02-25T00:00:00Z'),
      tenantId: 'tenant_1',
      orderCode: 'ORD-1234',
      status: OrderStatus.SHIPPED,
      customerName: 'Jane Doe',
      total: 49.99,
      updatedAt: new Date('2026-03-01T00:00:00Z'),
    };
    repository.findByCode.mockResolvedValue(order);

    const result = await tool.execute(call({ orderId: ' ORD-1234 ' }), CONTEXT);

    expect(repository.findByCode).toHaveBeenCalledWith('tenant_1', 'ORD-1234');
    expect(result).toMatchObject({
      succeeded: true,
      output: { found: true, orderId: 'ORD-1234', status: OrderStatus.SHIPPED },
    });
  });

  it('reports an unknown code as not found', async () => {
    repository.findByCode.mockResolvedValue(null);

    const result = await tool.execute(call({ orderId: 'ORD-9999' }), CONTEXT);

    expect(result).toMatchObject({ succeeded: true, output: { found: false, orderId: 'ORD-9999' } });
  });

  it.each([{}, { orderId: 'None' }, { orderId: 'No se proporcionó el código de pedido' }])(
    'does not query the repository without a plausible code (%j) and tells the AI to ask',
    async (args) => {
      const result = await tool.execute(call(args), CONTEXT);

      expect(repository.findByCode).not.toHaveBeenCalled();
      expect(result.succeeded).toBe(false);
      expect(result.errorMessage).toMatch(/Ask the customer for their order code/);
    },
  );
});
