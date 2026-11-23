import type { BotTestExchangeRepositoryPort } from '../../../domain';
import { BOT_TEST_CHAT_LIMIT, ClearBotTestChatUseCase, GetBotTestChatUseCase } from './bot-test-chat.use-cases';

describe('"Probá tu bot" saved chat', () => {
  const exchanges = { append: jest.fn(), list: jest.fn().mockResolvedValue([]), clear: jest.fn() };
  const port = exchanges as unknown as BotTestExchangeRepositoryPort;

  it('lists the chat of that admin in that company', async () => {
    await expect(new GetBotTestChatUseCase(port).execute('tenant_1', 'user_1')).resolves.toEqual([]);

    expect(BOT_TEST_CHAT_LIMIT).toBe(100);
    expect(exchanges.list).toHaveBeenCalledWith('tenant_1', 'user_1', 100);
  });

  it("clears only that admin's chat", async () => {
    await new ClearBotTestChatUseCase(port).execute('tenant_1', 'user_1');

    expect(exchanges.clear).toHaveBeenCalledWith('tenant_1', 'user_1');
  });
});
