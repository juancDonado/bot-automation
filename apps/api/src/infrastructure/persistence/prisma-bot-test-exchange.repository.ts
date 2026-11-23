import { Injectable } from '@nestjs/common';
import type { BotTestExchange, Prisma } from '@prisma/client';
import type {
  BotTestAction,
  BotTestExchangeRecord,
  BotTestExchangeRepositoryPort,
  BotTestOutcome,
  NewBotTestExchange,
} from '../../domain';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class PrismaBotTestExchangeRepository implements BotTestExchangeRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async append(exchange: NewBotTestExchange): Promise<BotTestExchangeRecord> {
    const row = await this.prisma.botTestExchange.create({
      data: {
        tenantId: exchange.tenantId,
        userId: exchange.userId,
        systemPrompt: exchange.systemPrompt,
        message: exchange.message,
        reply: exchange.reply,
        outcome: exchange.outcome,
        actions: exchange.actions as unknown as Prisma.InputJsonValue,
        createdAt: exchange.at,
      },
    });
    return toRecord(row);
  }

  async list(tenantId: string, userId: string, limit: number): Promise<BotTestExchangeRecord[]> {
    const rows = await this.prisma.botTestExchange.findMany({
      where: { tenantId, userId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit,
    });
    return rows.reverse().map(toRecord);
  }

  async clear(tenantId: string, userId: string): Promise<void> {
    await this.prisma.botTestExchange.deleteMany({ where: { tenantId, userId } });
  }

  async keepLatest(tenantId: string, userId: string, count: number): Promise<void> {
    // The newest exchange past the limit is the cutoff: only it and older ones go, so an exchange
    // saved meanwhile by another send is never touched. Under the limit there is nothing to do.
    const cutoff = await this.prisma.botTestExchange.findFirst({
      where: { tenantId, userId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: count,
      select: { id: true, createdAt: true },
    });
    if (!cutoff) return;
    await this.prisma.botTestExchange.deleteMany({
      where: {
        tenantId,
        userId,
        OR: [{ createdAt: { lt: cutoff.createdAt } }, { createdAt: cutoff.createdAt, id: { lte: cutoff.id } }],
      },
    });
  }
}

function toRecord(row: BotTestExchange): BotTestExchangeRecord {
  return {
    id: row.id,
    tenantId: row.tenantId,
    userId: row.userId,
    systemPrompt: row.systemPrompt,
    message: row.message,
    reply: row.reply,
    outcome: row.outcome as BotTestOutcome,
    actions: row.actions as unknown as BotTestAction[],
    at: row.createdAt,
  };
}
