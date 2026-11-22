import { Body, HttpCode, Param, Post } from '@nestjs/common';
import { z } from 'zod';
import { TestBotUseCase, type TestBotResult } from '../../../application';
import { parseInput } from './parse-input.util';
import { PortalAccess, PortalController } from './portal-access.decorator';

const testSchema = z.object({
  systemPrompt: z.string().max(20_000),
  history: z.array(z.object({ from: z.enum(['customer', 'bot']), text: z.string().max(20_000) })).max(40),
  message: z.string().trim().min(1).max(2_000),
});

/** "Probá tu bot": tries the company's bot with a draft prompt, without side effects. */
@PortalController('portal/tenants/:tenantId/bot')
export class BotPlaygroundController {
  constructor(private readonly testBot: TestBotUseCase) {}

  @Post('test')
  @HttpCode(200)
  @PortalAccess('bot.manage')
  async test(@Param('tenantId') tenantId: string, @Body() body: unknown): Promise<TestBotResult> {
    const input = parseInput(testSchema, body);
    return this.testBot.execute({ tenantId, ...input });
  }
}
