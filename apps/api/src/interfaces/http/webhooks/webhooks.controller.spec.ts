import { HTTP_CODE_METADATA } from '@nestjs/common/constants';
import { ForbiddenException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import type { Request } from 'express';
import {
  ChannelAdapterRegistryService,
  EnqueueInboundMessagesUseCase,
  ResolveTenantContextUseCase,
} from '../../../application';
import {
  ChannelType,
  Tenant,
  type ChannelAdapterPort,
  type InboundMessageQueuePort,
  type TenantChannelContext,
  type TenantRepositoryPort,
} from '../../../domain';
import { WebhooksController } from './webhooks.controller';

const TENANT_ID = 'tenant_1';
const CREATED_AT = new Date('2026-11-01T00:00:00Z');

function tenant(isActive: boolean): Tenant {
  return Tenant.create({ id: TENANT_ID, name: 'Acme', isActive, createdAt: CREATED_AT });
}

function channelContext(isActive: boolean): TenantChannelContext {
  return {
    tenantId: TENANT_ID,
    channel: ChannelType.WHATSAPP,
    credentials: { verifyToken: 'verify-me', appSecret: 'secret' },
    aiSystemPrompt: '',
    isActive,
  };
}

function signedRequest(): RawBodyRequest<Request> {
  return {
    headers: { 'x-hub-signature-256': 'sha256=abc' },
    rawBody: Buffer.from('{"entry":[]}'),
    body: { entry: [] },
  } as unknown as RawBodyRequest<Request>;
}

describe('WebhooksController', () => {
  let tenants: jest.Mocked<TenantRepositoryPort>;
  let adapter: jest.Mocked<ChannelAdapterPort>;
  let queue: jest.Mocked<InboundMessageQueuePort>;
  let controller: WebhooksController;

  beforeEach(() => {
    tenants = { findById: jest.fn(), findChannelContext: jest.fn() };
    adapter = {
      channel: ChannelType.WHATSAPP,
      verifyWebhookSignature: jest.fn().mockReturnValue(true),
      normalizeInbound: jest.fn().mockResolvedValue([{ id: 'm1' }]),
      sendOutbound: jest.fn(),
    };
    queue = { enqueue: jest.fn().mockResolvedValue(undefined) };
    controller = new WebhooksController(
      new ResolveTenantContextUseCase(tenants),
      new ChannelAdapterRegistryService([adapter]),
      new EnqueueInboundMessagesUseCase(queue),
    );
  });

  describe('receive (POST)', () => {
    it('verifies the signature and enqueues the messages of an active channel', async () => {
      tenants.findById.mockResolvedValue(tenant(true));
      tenants.findChannelContext.mockResolvedValue(channelContext(true));

      await expect(controller.receive('whatsapp', TENANT_ID, signedRequest())).resolves.toEqual({
        status: 'EVENT_RECEIVED',
      });
      expect(adapter.verifyWebhookSignature).toHaveBeenCalled();
      expect(queue.enqueue).toHaveBeenCalledTimes(1);
    });

    it('rejects an invalid signature', async () => {
      tenants.findById.mockResolvedValue(tenant(true));
      tenants.findChannelContext.mockResolvedValue(channelContext(true));
      adapter.verifyWebhookSignature.mockReturnValue(false);

      await expect(controller.receive('whatsapp', TENANT_ID, signedRequest())).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
      expect(queue.enqueue).not.toHaveBeenCalled();
    });

    it('acknowledges and drops events of an inactive company, so Meta stops retrying', async () => {
      tenants.findById.mockResolvedValue(tenant(false));

      await expect(controller.receive('whatsapp', TENANT_ID, signedRequest())).resolves.toEqual({
        status: 'EVENT_RECEIVED',
      });
      expect(adapter.normalizeInbound).not.toHaveBeenCalled();
      expect(queue.enqueue).not.toHaveBeenCalled();
    });

    it('acknowledges and drops events of an inactive channel', async () => {
      tenants.findById.mockResolvedValue(tenant(true));
      tenants.findChannelContext.mockResolvedValue(channelContext(false));

      await expect(controller.receive('whatsapp', TENANT_ID, signedRequest())).resolves.toEqual({
        status: 'EVENT_RECEIVED',
      });
      expect(queue.enqueue).not.toHaveBeenCalled();
    });

    it('answers 404 for an unknown company', async () => {
      tenants.findById.mockResolvedValue(null);

      await expect(controller.receive('whatsapp', TENANT_ID, signedRequest())).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('answers 404 for a channel the company never configured', async () => {
      tenants.findById.mockResolvedValue(tenant(true));
      tenants.findChannelContext.mockResolvedValue(null);

      await expect(controller.receive('whatsapp', TENANT_ID, signedRequest())).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe('verify (GET)', () => {
    it('echoes the challenge when the token matches', async () => {
      tenants.findById.mockResolvedValue(tenant(true));
      tenants.findChannelContext.mockResolvedValue(channelContext(true));

      await expect(controller.verify('whatsapp', TENANT_ID, 'subscribe', 'verify-me', '42')).resolves.toBe('42');
    });

    it('refuses to subscribe an inactive company', async () => {
      tenants.findById.mockResolvedValue(tenant(false));

      await expect(controller.verify('whatsapp', TENANT_ID, 'subscribe', 'verify-me', '42')).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    });

    it('answers 404 for an unknown company', async () => {
      tenants.findById.mockResolvedValue(null);

      await expect(controller.verify('whatsapp', TENANT_ID, 'subscribe', 'verify-me', '42')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  it('acknowledges Meta with 200, the status its webhooks expect', () => {
    expect(Reflect.getMetadata(HTTP_CODE_METADATA, WebhooksController.prototype.receive)).toBe(200);
  });
});
