import { Logger } from '@nestjs/common';
import type { AIToolHandlerPort, TenantToolSourcePort } from '../../domain';
import { AiToolHandlerRegistryService } from './ai-tool-handler-registry.service';

function handler(name: string, description = `${name} tool`): AIToolHandlerPort {
  return { definition: { name, description, parametersSchema: { type: 'object' } }, execute: jest.fn() };
}

describe('AiToolHandlerRegistryService', () => {
  let tenantSource: jest.Mocked<TenantToolSourcePort>;

  beforeAll(() => {
    Logger.overrideLogger(false);
  });
  afterAll(() => {
    Logger.overrideLogger(['log', 'error', 'warn', 'debug', 'verbose', 'fatal']);
  });

  beforeEach(() => {
    tenantSource = { toolsFor: jest.fn().mockResolvedValue([]) };
  });

  it('gives a tenant the built-in tools plus its own', async () => {
    const leadTool = handler('registrar_lead');
    tenantSource.toolsFor.mockResolvedValue([leadTool]);
    const registry = new AiToolHandlerRegistryService([handler('get_order_status')], tenantSource);

    const tools = await registry.toolsFor('tenant_1');

    expect(tenantSource.toolsFor).toHaveBeenCalledWith('tenant_1');
    expect(tools.definitions().map((d) => d.name)).toEqual(['get_order_status', 'registrar_lead']);
    expect(tools.resolve('registrar_lead')).toBe(leadTool);
    expect(tools.resolve('unknown')).toBeUndefined();
  });

  it('keeps the built-in tool when a tenant tool has the same name', async () => {
    const builtIn = handler('escalate_to_human', 'built-in');
    tenantSource.toolsFor.mockResolvedValue([handler('escalate_to_human', 'tenant override')]);
    const registry = new AiToolHandlerRegistryService([builtIn], tenantSource);

    const tools = await registry.toolsFor('tenant_1');

    expect(tools.definitions()).toEqual([builtIn.definition]);
    expect(tools.resolve('escalate_to_human')).toBe(builtIn);
  });

  it('isolates tenants: each call asks the source for that tenant only', async () => {
    const registry = new AiToolHandlerRegistryService([], tenantSource);

    await registry.toolsFor('tenant_a');
    await registry.toolsFor('tenant_b');

    expect(tenantSource.toolsFor.mock.calls).toEqual([['tenant_a'], ['tenant_b']]);
  });

  it('names the built-in tools, which tenant tools cannot reuse', () => {
    const registry = new AiToolHandlerRegistryService(
      [handler('get_order_status'), handler('escalate_to_human')],
      tenantSource,
    );

    expect(registry.builtInToolNames()).toEqual(['get_order_status', 'escalate_to_human']);
  });
});
