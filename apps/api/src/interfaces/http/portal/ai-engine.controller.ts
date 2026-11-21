import { Body, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import { z } from 'zod';
import {
  GetAiEngineUseCase,
  SaveAiEngineUseCase,
  TestAiEngineUseCase,
  type AiEngineTestResult,
  type AiEngineView,
} from '../../../application';
import { AiProvider } from '../../../domain';
import { parseInput } from './parse-input.util';
import { PortalAccess, PortalController } from './portal-access.decorator';

const saveBodySchema = z.union([
  z.object({ provider: z.literal('PLATFORM') }).strict(),
  z.object({
    provider: z.nativeEnum(AiProvider),
    model: z.string().max(200),
    baseUrl: z.string().max(500).nullish(),
    apiKey: z.string().max(1000).optional(),
  }),
]);

/** A tenant's own AI engine (provider, model, key). Platform admin only, like the rest of the bot setup. */
@PortalController('portal/tenants/:tenantId/ai-engine')
export class AiEngineController {
  constructor(
    private readonly getAiEngine: GetAiEngineUseCase,
    private readonly saveAiEngine: SaveAiEngineUseCase,
    private readonly testAiEngine: TestAiEngineUseCase,
  ) {}

  @Get()
  @PortalAccess('bot.manage')
  async get(@Param('tenantId') tenantId: string): Promise<AiEngineView> {
    return this.getAiEngine.execute(tenantId);
  }

  @Put()
  @PortalAccess('bot.manage')
  async save(@Param('tenantId') tenantId: string, @Body() body: unknown): Promise<AiEngineView> {
    return this.saveAiEngine.execute(tenantId, parseInput(saveBodySchema, body));
  }

  @Post('test')
  @HttpCode(200)
  @PortalAccess('bot.manage')
  async test(@Param('tenantId') tenantId: string): Promise<AiEngineTestResult> {
    return this.testAiEngine.execute(tenantId);
  }
}
