import { BadRequestException } from '@nestjs/common';
import type { TestBotUseCase } from '../../../application';
import { BotPlaygroundController } from './bot-playground.controller';

describe('BotPlaygroundController', () => {
  let execute: jest.Mock;
  let controller: BotPlaygroundController;

  beforeEach(() => {
    execute = jest.fn().mockResolvedValue({ reply: 'Hola', outcome: 'REPLIED', actions: [] });
    controller = new BotPlaygroundController({ execute } as unknown as TestBotUseCase);
  });

  const body = (overrides: object = {}) => ({
    systemPrompt: 'Sos el bot.',
    history: [],
    message: 'Hola',
    ...overrides,
  });

  it('runs the playground for the company in the URL', async () => {
    await expect(controller.test('tenant_1', body())).resolves.toEqual({
      reply: 'Hola',
      outcome: 'REPLIED',
      actions: [],
    });
    expect(execute).toHaveBeenCalledWith({
      tenantId: 'tenant_1',
      systemPrompt: 'Sos el bot.',
      history: [],
      message: 'Hola',
    });
  });

  it.each([
    ['a prompt over 20000 characters', { systemPrompt: 'a'.repeat(20_001) }],
    ['more than 40 turns', { history: Array.from({ length: 41 }, () => ({ from: 'customer', text: 'x' })) }],
    ['an empty message', { message: '   ' }],
    ['a message over 2000 characters', { message: 'a'.repeat(2_001) }],
  ])('rejects %s', async (_case, overrides) => {
    await expect(controller.test('tenant_1', body(overrides))).rejects.toThrow(BadRequestException);
    expect(execute).not.toHaveBeenCalled();
  });

  it('accepts a long bot reply in the history', async () => {
    await controller.test('tenant_1', body({ history: [{ from: 'bot', text: 'a'.repeat(5_000) }] }));

    expect(execute).toHaveBeenCalled();
  });
});
