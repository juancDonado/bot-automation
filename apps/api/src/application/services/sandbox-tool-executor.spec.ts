import type { AIToolCall, AIToolExecutionContext, AIToolHandlerPort } from '../../domain';
import { ChannelType } from '../../domain';
import { TenantToolset } from './ai-tool-handler-registry.service';
import { SandboxToolExecutor } from './sandbox-tool-executor';

const CONTEXT: AIToolExecutionContext = {
  tenantId: 'tenant_1',
  conversationId: 'playground',
  channel: ChannelType.WHATSAPP,
  contact: { externalId: 'playground', displayName: 'Cliente de prueba' },
  inboundExternalMessageId: 'playground',
};

function handler(name: string, sideEffects?: boolean): jest.Mocked<AIToolHandlerPort> {
  return {
    definition: { name, description: name, parametersSchema: {} },
    ...(sideEffects === undefined ? {} : { sideEffects }),
    execute: jest
      .fn()
      .mockResolvedValue({ toolCallId: 'c', toolName: name, succeeded: true, output: { status: 'SHIPPED' } }),
  };
}

const call = (name: string): AIToolCall => ({ id: `call_${name}`, name, arguments: { code: 'ORD-1' } });

describe('SandboxToolExecutor', () => {
  it('really runs a tool that declares no side effects', async () => {
    const orders = handler('get_order_status', false);
    const sandbox = new SandboxToolExecutor(new TenantToolset([orders]), CONTEXT);

    const result = await sandbox.execute(call('get_order_status'));

    expect(orders.execute).toHaveBeenCalledWith(call('get_order_status'), CONTEXT);
    expect(result.output).toEqual({ status: 'SHIPPED' });
    expect(sandbox.actions()).toEqual([
      { tool: 'get_order_status', arguments: { code: 'ORD-1' }, simulated: false, succeeded: true },
    ]);
  });

  it.each([
    ['escalate_to_human', true],
    ['crear_pedido', undefined],
  ])('simulates %s (side effects) without running it', async (name, sideEffects) => {
    const tool = handler(name, sideEffects);
    const sandbox = new SandboxToolExecutor(new TenantToolset([tool]), CONTEXT);

    const result = await sandbox.execute(call(name));

    expect(tool.execute).not.toHaveBeenCalled();
    expect(result).toEqual({
      toolCallId: `call_${name}`,
      toolName: name,
      succeeded: true,
      output: { ok: true, simulated: true },
    });
    expect(sandbox.actions()).toEqual([{ tool: name, arguments: { code: 'ORD-1' }, simulated: true, succeeded: true }]);
  });

  it('answers an unknown tool with an error, like the real bot', async () => {
    const sandbox = new SandboxToolExecutor(new TenantToolset([]), CONTEXT);

    const result = await sandbox.execute(call('no_existe'));

    expect(result.succeeded).toBe(false);
    expect(result.errorMessage).toContain('no_existe');
  });

  it('keeps going when a real tool fails', async () => {
    const orders = handler('get_order_status', false);
    orders.execute.mockRejectedValue(new Error('db down'));
    const sandbox = new SandboxToolExecutor(new TenantToolset([orders]), CONTEXT);

    const result = await sandbox.execute(call('get_order_status'));

    expect(result.succeeded).toBe(false);
    expect(sandbox.actions()[0]).toMatchObject({ simulated: false, succeeded: false });
  });
});
