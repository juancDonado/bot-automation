import { BadRequestException } from '@nestjs/common';
import type { GetPortalConversationUseCase, ListPortalConversationsUseCase } from '../../../application';
import { ChannelType, ConversationStatus } from '../../../domain';
import { ConversationsController } from './conversations.controller';

describe('ConversationsController', () => {
  let list: { execute: jest.Mock };
  let controller: ConversationsController;

  beforeEach(() => {
    list = { execute: jest.fn().mockResolvedValue({ items: [], nextCursor: null }) };
    controller = new ConversationsController(
      list as unknown as ListPortalConversationsUseCase,
      { execute: jest.fn() } as unknown as GetPortalConversationUseCase,
    );
  });

  it('parses the query: onlyLeads=true becomes a boolean and limit a number', async () => {
    await controller.list('tenant_1', { onlyLeads: 'true', limit: '10', status: 'WAITING_HUMAN', channel: 'WHATSAPP' });

    expect(list.execute).toHaveBeenCalledWith('tenant_1', {
      onlyLeads: true,
      limit: 10,
      status: ConversationStatus.WAITING_HUMAN,
      channel: ChannelType.WHATSAPP,
    });
  });

  it('rejects an unknown status with 400', async () => {
    await expect(controller.list('tenant_1', { status: 'FOO' })).rejects.toThrow(BadRequestException);
  });

  it('serializes dates as ISO strings', async () => {
    list.execute.mockResolvedValue({
      items: [
        {
          id: 'c1',
          channel: ChannelType.WHATSAPP,
          contact: { externalId: '1', displayName: null },
          status: ConversationStatus.OPEN,
          lastMessageAt: new Date('2026-11-12T10:00:00Z'),
          lastMessagePreview: null,
          hasLead: false,
          hasHandoff: false,
        },
      ],
      nextCursor: null,
    });

    const body = await controller.list('tenant_1', {});

    expect(body.conversations[0].lastMessageAt).toBe('2026-11-12T10:00:00.000Z');
  });
});
