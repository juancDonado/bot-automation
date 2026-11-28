import { BadRequestException } from '@nestjs/common';
import type { ManageConversationTagsUseCase, SetConversationTagsUseCase } from '../../../application';
import { TagsController } from './tags.controller';

const VENTA = { id: 'tag_venta', name: 'Venta', color: 'green' };

describe('TagsController', () => {
  let manage: { list: jest.Mock; create: jest.Mock; update: jest.Mock; remove: jest.Mock };
  let setTags: { execute: jest.Mock };
  let controller: TagsController;

  beforeEach(() => {
    manage = {
      list: jest.fn().mockResolvedValue([VENTA]),
      create: jest.fn().mockResolvedValue(VENTA),
      update: jest.fn().mockResolvedValue(VENTA),
      remove: jest.fn().mockResolvedValue(undefined),
    };
    setTags = { execute: jest.fn().mockResolvedValue([VENTA]) };
    controller = new TagsController(
      manage as unknown as ManageConversationTagsUseCase,
      setTags as unknown as SetConversationTagsUseCase,
    );
  });

  it('lists, creates, updates and removes the tags of the company', async () => {
    await expect(controller.list('tenant_1')).resolves.toEqual({ tags: [VENTA] });
    await expect(controller.create('tenant_1', { name: 'Venta', color: 'green' })).resolves.toEqual({ tag: VENTA });
    await expect(controller.update('tenant_1', 'tag_venta', { name: 'Venta', color: 'green' })).resolves.toEqual({
      tag: VENTA,
    });
    await controller.remove('tenant_1', 'tag_venta');

    expect(manage.create).toHaveBeenCalledWith('tenant_1', { name: 'Venta', color: 'green' });
    expect(manage.update).toHaveBeenCalledWith('tenant_1', 'tag_venta', { name: 'Venta', color: 'green' });
    expect(manage.remove).toHaveBeenCalledWith('tenant_1', 'tag_venta');
  });

  it('takes the description for the bot when creating a tag', async () => {
    await controller.create('tenant_1', { name: 'Crédito', color: 'blue', aiDescription: 'Pregunta por cuotas' });

    expect(manage.create).toHaveBeenCalledWith('tenant_1', {
      name: 'Crédito',
      color: 'blue',
      aiDescription: 'Pregunta por cuotas',
    });
  });

  it('takes a null description to stop the bot using a tag', async () => {
    await controller.update('tenant_1', 'tag_venta', { name: 'Venta', color: 'green', aiDescription: null });

    expect(manage.update).toHaveBeenCalledWith('tenant_1', 'tag_venta', {
      name: 'Venta',
      color: 'green',
      aiDescription: null,
    });
  });

  it('sets the tags of a conversation', async () => {
    await expect(controller.setForConversation('tenant_1', 'conv_1', { tagIds: ['tag_venta'] })).resolves.toEqual({
      tags: [VENTA],
    });
    expect(setTags.execute).toHaveBeenCalledWith('tenant_1', 'conv_1', ['tag_venta']);
  });

  it.each([
    ['a tag without a name', () => controller.create('tenant_1', { color: 'green' })],
    ['a tag with an extra field', () => controller.create('tenant_1', { name: 'X', color: 'red', emoji: '🔥' })],
    ['tag ids that are not a list', () => controller.setForConversation('tenant_1', 'conv_1', { tagIds: 'tag_venta' })],
  ])('rejects %s', async (_label, run) => {
    await expect(run()).rejects.toThrow(BadRequestException);
  });
});
