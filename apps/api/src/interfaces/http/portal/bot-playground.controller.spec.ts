import { BadRequestException } from '@nestjs/common';
import type { ClearBotTestChatUseCase, GetBotTestChatUseCase, TestBotUseCase } from '../../../application';
import type { BotTestExchangeRecord, User } from '../../../domain';
import { BotPlaygroundController } from './bot-playground.controller';

const ADMIN = { id: 'user_1', name: 'Admin' } as User;
const EXCHANGE: BotTestExchangeRecord = {
  id: 'x1',
  tenantId: 'tenant_1',
  userId: 'user_1',
  systemPrompt: 'Sos el bot.',
  message: 'Hola',
  reply: '¡Hola!',
  outcome: 'REPLIED',
  actions: [],
  at: new Date('2026-11-23T10:00:00.000Z'),
};
const VIEW = {
  id: 'x1',
  systemPrompt: 'Sos el bot.',
  message: 'Hola',
  reply: '¡Hola!',
  outcome: 'REPLIED',
  actions: [],
  at: '2026-11-23T10:00:00.000Z',
};

describe('BotPlaygroundController', () => {
  let test: jest.Mock;
  let chat: jest.Mock;
  let clear: jest.Mock;
  let controller: BotPlaygroundController;

  beforeEach(() => {
    test = jest.fn().mockResolvedValue(EXCHANGE);
    chat = jest.fn().mockResolvedValue([EXCHANGE]);
    clear = jest.fn().mockResolvedValue(undefined);
    controller = new BotPlaygroundController(
      { execute: test } as unknown as TestBotUseCase,
      { execute: chat } as unknown as GetBotTestChatUseCase,
      { execute: clear } as unknown as ClearBotTestChatUseCase,
    );
  });

  const body = (overrides: object = {}) => ({ systemPrompt: 'Sos el bot.', message: 'Hola', ...overrides });

  it('runs the playground as the signed-in admin', async () => {
    await expect(controller.test('tenant_1', body(), ADMIN)).resolves.toEqual(VIEW);
    expect(test).toHaveBeenCalledWith({
      tenantId: 'tenant_1',
      userId: 'user_1',
      systemPrompt: 'Sos el bot.',
      message: 'Hola',
    });
  });

  it('lists the admin chat', async () => {
    await expect(controller.chat('tenant_1', ADMIN)).resolves.toEqual({ exchanges: [VIEW] });
    expect(chat).toHaveBeenCalledWith('tenant_1', 'user_1');
  });

  it('clears the admin chat', async () => {
    await controller.clear('tenant_1', ADMIN);
    expect(clear).toHaveBeenCalledWith('tenant_1', 'user_1');
  });

  it.each([
    ['a prompt over 20000 characters', { systemPrompt: 'a'.repeat(20_001) }],
    ['an empty message', { message: '   ' }],
    ['a message over 2000 characters', { message: 'a'.repeat(2_001) }],
    ['a body with history', { history: [] }],
  ])('rejects %s', async (_case, overrides) => {
    await expect(controller.test('tenant_1', body(overrides), ADMIN)).rejects.toThrow(BadRequestException);
    expect(test).not.toHaveBeenCalled();
  });
});
