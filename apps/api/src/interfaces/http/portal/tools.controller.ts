import { Body, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { z } from 'zod';
import { DeleteToolUseCase, ListToolsUseCase, SaveToolUseCase } from '../../../application';
import type { ToolView } from '../../../domain';
import { MAX_TOOL_TIMEOUT_MS, MIN_TOOL_TIMEOUT_MS } from '../../../domain';
import { parseInput } from './parse-input.util';
import { PortalAccess, PortalController } from './portal-access.decorator';
import { webhookUrlSchema } from './webhook-url.schema';

const toolFields = {
  name: z.string().max(64),
  description: z.string().max(1000),
  parametersSchema: z.record(z.unknown()),
  webhookUrl: webhookUrlSchema,
  webhookSecret: z.string().max(500),
  timeoutMs: z.number().int().min(MIN_TOOL_TIMEOUT_MS).max(MAX_TOOL_TIMEOUT_MS),
  isActive: z.boolean(),
  countsAsLead: z.boolean(),
  readOnly: z.boolean(),
};

const createBodySchema = z
  .object({
    ...toolFields,
    timeoutMs: toolFields.timeoutMs.default(10_000),
    isActive: toolFields.isActive.default(true),
    countsAsLead: toolFields.countsAsLead.default(false),
    readOnly: toolFields.readOnly.default(false),
  })
  .strict();

const updateBodySchema = z.object(toolFields).partial().strict();

/** A company's workflow tools: only the platform admin configures what the bot can do. */
@PortalController('portal/tenants/:tenantId/tools')
export class ToolsController {
  constructor(
    private readonly listTools: ListToolsUseCase,
    private readonly saveTool: SaveToolUseCase,
    private readonly deleteTool: DeleteToolUseCase,
  ) {}

  @Get()
  @PortalAccess('bot.manage')
  async list(@Param('tenantId') tenantId: string): Promise<{ tools: readonly ToolView[] }> {
    return { tools: await this.listTools.execute(tenantId) };
  }

  @Post()
  @PortalAccess('bot.manage')
  async create(@Param('tenantId') tenantId: string, @Body() body: unknown): Promise<ToolView> {
    return this.saveTool.create(tenantId, parseInput(createBodySchema, body));
  }

  @Patch(':toolId')
  @PortalAccess('bot.manage')
  async update(
    @Param('tenantId') tenantId: string,
    @Param('toolId') toolId: string,
    @Body() body: unknown,
  ): Promise<ToolView> {
    return this.saveTool.update(tenantId, toolId, parseInput(updateBodySchema, body));
  }

  @Delete(':toolId')
  @HttpCode(204)
  @PortalAccess('bot.manage')
  async remove(@Param('tenantId') tenantId: string, @Param('toolId') toolId: string): Promise<void> {
    await this.deleteTool.execute(tenantId, toolId);
  }
}
