import { BadRequestException } from '@nestjs/common';
import type { DeleteToolUseCase, ListToolsUseCase, SaveToolUseCase } from '../../../application';
import { ToolsController } from './tools.controller';

describe('ToolsController', () => {
  let save: { create: jest.Mock; update: jest.Mock };
  let controller: ToolsController;

  beforeEach(() => {
    save = { create: jest.fn().mockResolvedValue({}), update: jest.fn().mockResolvedValue({}) };
    controller = new ToolsController(
      { execute: jest.fn() } as unknown as ListToolsUseCase,
      save as unknown as SaveToolUseCase,
      { execute: jest.fn() } as unknown as DeleteToolUseCase,
    );
  });

  it('fills the defaults of a new tool', async () => {
    await controller.create('tenant_1', {
      name: 'registrar_lead',
      description: 'Registra un lead',
      parametersSchema: { type: 'object' },
      webhookUrl: 'http://n8n:5678/webhook/lead',
      webhookSecret: 's',
    });

    expect(save.create).toHaveBeenCalledWith('tenant_1', {
      name: 'registrar_lead',
      description: 'Registra un lead',
      parametersSchema: { type: 'object' },
      webhookUrl: 'http://n8n:5678/webhook/lead',
      webhookSecret: 's',
      timeoutMs: 10_000,
      isActive: true,
      countsAsLead: false,
      readOnly: false,
    });
  });

  it('rejects a plain-http webhook on a public host with 400', async () => {
    await expect(
      controller.update('tenant_1', 'tool_1', { webhookUrl: 'http://n8n.example.com/webhook' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects an unknown field with 400', async () => {
    await expect(controller.update('tenant_1', 'tool_1', { tenantId: 'tenant_2' })).rejects.toThrow(
      BadRequestException,
    );
  });
});
