import { BadRequestException } from '@nestjs/common';
import type { GetAiEngineUseCase, SaveAiEngineUseCase, TestAiEngineUseCase } from '../../../application';
import { AiProvider } from '../../../domain';
import { AiEngineController } from './ai-engine.controller';

describe('AiEngineController', () => {
  let save: { execute: jest.Mock };
  let controller: AiEngineController;

  beforeEach(() => {
    save = { execute: jest.fn().mockResolvedValue({}) };
    controller = new AiEngineController(
      { execute: jest.fn() } as unknown as GetAiEngineUseCase,
      save as unknown as SaveAiEngineUseCase,
      { execute: jest.fn() } as unknown as TestAiEngineUseCase,
    );
  });

  it('rejects an unknown provider with 400', async () => {
    await expect(controller.save('t1', { provider: 'FOO', model: 'x' })).rejects.toThrow(BadRequestException);
  });

  it('rejects a model name longer than 200 characters', async () => {
    await expect(
      controller.save('t1', { provider: AiProvider.OPENAI, model: 'x'.repeat(201), apiKey: 'k' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('passes a valid body to the use case', async () => {
    await controller.save('t1', { provider: 'ANTHROPIC', model: 'claude-haiku-5-5', apiKey: 'sk-ant-1' });

    expect(save.execute).toHaveBeenCalledWith('t1', {
      provider: AiProvider.ANTHROPIC,
      model: 'claude-haiku-5-5',
      apiKey: 'sk-ant-1',
    });
  });

  it('accepts going back to the platform engine with no other field', async () => {
    await controller.save('t1', { provider: 'PLATFORM' });

    expect(save.execute).toHaveBeenCalledWith('t1', { provider: 'PLATFORM' });
  });
});
