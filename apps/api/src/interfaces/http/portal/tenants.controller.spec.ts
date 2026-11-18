import { BadRequestException } from '@nestjs/common';
import type {
  CreateTenantUseCase,
  GetTenantUseCase,
  ListTenantsUseCase,
  UpdateTenantUseCase,
} from '../../../application';
import { TenantsController } from './tenants.controller';

describe('TenantsController', () => {
  let update: { execute: jest.Mock };
  let controller: TenantsController;

  beforeEach(() => {
    update = { execute: jest.fn().mockResolvedValue({}) };
    controller = new TenantsController(
      { execute: jest.fn() } as unknown as ListTenantsUseCase,
      { execute: jest.fn() } as unknown as CreateTenantUseCase,
      { execute: jest.fn() } as unknown as GetTenantUseCase,
      update as unknown as UpdateTenantUseCase,
    );
  });

  it.each(['ftp://x', 'http://n8n.example.com/hook', 'not a url'])(
    'rejects the hand-off webhook URL %s with 400',
    async (handoffWebhookUrl) => {
      await expect(controller.update('tenant_1', { handoffWebhookUrl })).rejects.toThrow(BadRequestException);
    },
  );

  it.each(['https://n8n.example.com/hook', 'http://localhost:5678/webhook/handoff', null])(
    'accepts the hand-off webhook URL %s',
    async (handoffWebhookUrl) => {
      await controller.update('tenant_1', { handoffWebhookUrl });

      expect(update.execute).toHaveBeenCalledWith('tenant_1', { handoffWebhookUrl });
    },
  );

  it('rejects an unknown field with 400', async () => {
    await expect(controller.update('tenant_1', { verifyToken: 'x' })).rejects.toThrow(BadRequestException);
  });
});
