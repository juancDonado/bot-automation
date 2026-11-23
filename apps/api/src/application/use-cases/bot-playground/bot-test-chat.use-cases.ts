import { Inject, Injectable } from '@nestjs/common';
import type { BotTestExchangeRecord, BotTestExchangeRepositoryPort } from '../../../domain';
import { BOT_TEST_EXCHANGE_REPOSITORY_PORT } from '../../ports/injection-tokens';

/** How many exchanges of the saved test chat the portal shows. */
export const BOT_TEST_CHAT_LIMIT = 100;

/** The admin's saved "Probá tu bot" chat with a company's bot. */
@Injectable()
export class GetBotTestChatUseCase {
  constructor(@Inject(BOT_TEST_EXCHANGE_REPOSITORY_PORT) private readonly exchanges: BotTestExchangeRepositoryPort) {}

  execute(tenantId: string, userId: string): Promise<BotTestExchangeRecord[]> {
    return this.exchanges.list(tenantId, userId, BOT_TEST_CHAT_LIMIT);
  }
}

/** "Reiniciar": forgets the admin's saved test chat with a company's bot. */
@Injectable()
export class ClearBotTestChatUseCase {
  constructor(@Inject(BOT_TEST_EXCHANGE_REPOSITORY_PORT) private readonly exchanges: BotTestExchangeRepositoryPort) {}

  execute(tenantId: string, userId: string): Promise<void> {
    return this.exchanges.clear(tenantId, userId);
  }
}
