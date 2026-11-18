import { BadRequestException } from '@nestjs/common';
import type {
  ListChannelsUseCase,
  SaveChannelUseCase,
  SetChannelActiveUseCase,
  TestChannelConnectionUseCase,
} from '../../../application';
import { ChannelType } from '../../../domain';
import { ChannelsController } from './channels.controller';

describe('ChannelsController', () => {
  let save: { execute: jest.Mock };
  let setActive: { execute: jest.Mock };
  let controller: ChannelsController;

  beforeEach(() => {
    save = { execute: jest.fn().mockResolvedValue({}) };
    setActive = { execute: jest.fn().mockResolvedValue({}) };
    controller = new ChannelsController(
      { execute: jest.fn() } as unknown as ListChannelsUseCase,
      save as unknown as SaveChannelUseCase,
      setActive as unknown as SetChannelActiveUseCase,
      { execute: jest.fn() } as unknown as TestChannelConnectionUseCase,
    );
  });

  it('rejects an unknown channel with 400', async () => {
    await expect(controller.save('tenant_1', 'telegram', { publicFields: {}, secrets: {} })).rejects.toThrow(
      BadRequestException,
    );
  });

  it('accepts the channel in lowercase, as it appears in the callback URL', async () => {
    await controller.save('tenant_1', 'whatsapp', { publicFields: { phoneNumberId: '1' } });

    expect(save.execute).toHaveBeenCalledWith('tenant_1', ChannelType.WHATSAPP, {
      publicFields: { phoneNumberId: '1' },
      secrets: {},
    });
  });

  it('rejects a non-boolean isActive with 400', async () => {
    await expect(controller.setActive('tenant_1', 'instagram', { isActive: 'yes' })).rejects.toThrow(
      BadRequestException,
    );
  });
});
