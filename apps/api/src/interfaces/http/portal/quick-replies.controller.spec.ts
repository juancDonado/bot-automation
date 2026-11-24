import { BadRequestException } from '@nestjs/common';
import type { ManageQuickRepliesUseCase } from '../../../application';
import { QuickRepliesController } from './quick-replies.controller';

describe('QuickRepliesController', () => {
  const REPLY = { id: 'qr_1', title: 'Horarios', body: 'De 9 a 18.', updatedAt: new Date('2026-11-24T10:00:00Z') };
  let manage: Record<'list' | 'create' | 'update' | 'remove', jest.Mock>;
  let controller: QuickRepliesController;

  beforeEach(() => {
    manage = {
      list: jest.fn().mockResolvedValue([REPLY]),
      create: jest.fn().mockResolvedValue(REPLY),
      update: jest.fn().mockResolvedValue(REPLY),
      remove: jest.fn().mockResolvedValue(undefined),
    };
    controller = new QuickRepliesController(manage as unknown as ManageQuickRepliesUseCase);
  });

  const VIEW = { id: 'qr_1', title: 'Horarios', body: 'De 9 a 18.', updatedAt: '2026-11-24T10:00:00.000Z' };

  it('lists, creates and edits with ISO dates', async () => {
    await expect(controller.list('tenant_1')).resolves.toEqual({ quickReplies: [VIEW] });
    await expect(controller.create('tenant_1', { title: 'Horarios', body: 'De 9 a 18.' })).resolves.toEqual({
      quickReply: VIEW,
    });
    await expect(controller.update('tenant_1', 'qr_1', { title: 'Horarios', body: 'De 9 a 18.' })).resolves.toEqual({
      quickReply: VIEW,
    });
    expect(manage.update).toHaveBeenCalledWith('tenant_1', 'qr_1', { title: 'Horarios', body: 'De 9 a 18.' });
  });

  it('rejects a body without title or text, or with unknown fields', async () => {
    await expect(controller.create('tenant_1', { title: 'Horarios' })).rejects.toThrow(BadRequestException);
    await expect(controller.create('tenant_1', { title: 'A', body: 'B', tenantId: 'other' })).rejects.toThrow(
      BadRequestException,
    );
    expect(manage.create).not.toHaveBeenCalled();
  });

  it('deletes', async () => {
    await controller.remove('tenant_1', 'qr_1');

    expect(manage.remove).toHaveBeenCalledWith('tenant_1', 'qr_1');
  });
});
