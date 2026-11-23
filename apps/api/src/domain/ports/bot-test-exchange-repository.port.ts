import type { BotTestExchangeRecord, NewBotTestExchange } from '../ai/bot-test-exchange';

/** The saved "Probá tu bot" chat of each admin in each company. */
export interface BotTestExchangeRepositoryPort {
  append(exchange: NewBotTestExchange): Promise<BotTestExchangeRecord>;
  /** The latest `limit` exchanges of that admin in that company, oldest first. */
  list(tenantId: string, userId: string, limit: number): Promise<BotTestExchangeRecord[]>;
  clear(tenantId: string, userId: string): Promise<void>;
  /** Forgets all but the latest `count` exchanges of that admin in that company. */
  keepLatest(tenantId: string, userId: string, count: number): Promise<void>;
}
