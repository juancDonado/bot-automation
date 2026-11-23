import { Body, Delete, Get, HttpCode, Param, Post } from '@nestjs/common';
import { z } from 'zod';
import { ClearBotTestChatUseCase, GetBotTestChatUseCase, TestBotUseCase } from '../../../application';
import type { BotTestAction, BotTestExchangeRecord, BotTestOutcome, User } from '../../../domain';
import { CurrentUser } from './current-user.decorator';
import { parseInput } from './parse-input.util';
import { PortalAccess, PortalController } from './portal-access.decorator';

const testSchema = z
  .object({
    systemPrompt: z.string().max(20_000),
    message: z.string().trim().min(1).max(2_000),
  })
  .strict();

/** One exchange of the saved test chat, as the portal shows it. */
export interface BotTestExchangeView {
  readonly id: string;
  readonly systemPrompt: string;
  readonly message: string;
  readonly reply: string | null;
  readonly outcome: BotTestOutcome;
  readonly actions: readonly BotTestAction[];
  readonly at: string;
}

function toView(exchange: BotTestExchangeRecord): BotTestExchangeView {
  return {
    id: exchange.id,
    systemPrompt: exchange.systemPrompt,
    message: exchange.message,
    reply: exchange.reply,
    outcome: exchange.outcome,
    actions: exchange.actions,
    at: exchange.at.toISOString(),
  };
}

/** "Probá tu bot": each admin's saved test chat with the company's bot, with a draft prompt. */
@PortalController('portal/tenants/:tenantId/bot')
export class BotPlaygroundController {
  constructor(
    private readonly testBot: TestBotUseCase,
    private readonly getChat: GetBotTestChatUseCase,
    private readonly clearChat: ClearBotTestChatUseCase,
  ) {}

  @Get('test')
  @PortalAccess('bot.manage')
  async chat(
    @Param('tenantId') tenantId: string,
    @CurrentUser() user: User,
  ): Promise<{ exchanges: BotTestExchangeView[] }> {
    const exchanges = await this.getChat.execute(tenantId, user.id);
    return { exchanges: exchanges.map(toView) };
  }

  @Post('test')
  @HttpCode(200)
  @PortalAccess('bot.manage')
  async test(
    @Param('tenantId') tenantId: string,
    @Body() body: unknown,
    @CurrentUser() user: User,
  ): Promise<BotTestExchangeView> {
    const input = parseInput(testSchema, body);
    return toView(await this.testBot.execute({ tenantId, userId: user.id, ...input }));
  }

  @Delete('test')
  @HttpCode(204)
  @PortalAccess('bot.manage')
  async clear(@Param('tenantId') tenantId: string, @CurrentUser() user: User): Promise<void> {
    await this.clearChat.execute(tenantId, user.id);
  }
}
