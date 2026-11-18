import { Body, Get, Param, Patch, Post } from '@nestjs/common';
import { z } from 'zod';
import { CreateTenantUseCase, GetTenantUseCase, ListTenantsUseCase, UpdateTenantUseCase } from '../../../application';
import type { TenantAdminView, TenantListItem, TenantMemberView, User } from '../../../domain';
import { MAX_AI_SYSTEM_PROMPT_LENGTH, MAX_TENANT_NAME_LENGTH } from '../../../domain';
import { CurrentUser } from './current-user.decorator';
import { parseInput } from './parse-input.util';
import { PortalAccess, PortalController } from './portal-access.decorator';
import { webhookUrlSchema } from './webhook-url.schema';

const createBodySchema = z.object({ name: z.string().max(MAX_TENANT_NAME_LENGTH) }).strict();

const updateBodySchema = z
  .object({
    name: z.string().max(MAX_TENANT_NAME_LENGTH),
    isActive: z.boolean(),
    aiSystemPrompt: z.string().max(MAX_AI_SYSTEM_PROMPT_LENGTH),
    handoffWebhookUrl: webhookUrlSchema.nullable(),
    handoffWebhookSecret: z.string().max(500),
  })
  .partial()
  .strict();

/** Companies: the platform admin manages them; members only read their own. */
@PortalController('portal/tenants')
export class TenantsController {
  constructor(
    private readonly listTenants: ListTenantsUseCase,
    private readonly createTenant: CreateTenantUseCase,
    private readonly getTenant: GetTenantUseCase,
    private readonly updateTenant: UpdateTenantUseCase,
  ) {}

  @Get()
  @PortalAccess('tenant.manage')
  async list(): Promise<{ tenants: readonly TenantListItem[] }> {
    return { tenants: await this.listTenants.execute() };
  }

  @Post()
  @PortalAccess('tenant.manage')
  async create(@Body() body: unknown): Promise<TenantAdminView> {
    return this.createTenant.execute(parseInput(createBodySchema, body));
  }

  @Get(':tenantId')
  @PortalAccess('tenant.read')
  async detail(
    @CurrentUser() user: User,
    @Param('tenantId') tenantId: string,
  ): Promise<TenantAdminView | TenantMemberView> {
    return this.getTenant.execute(user, tenantId);
  }

  @Patch(':tenantId')
  @PortalAccess('tenant.manage')
  async update(@Param('tenantId') tenantId: string, @Body() body: unknown): Promise<TenantAdminView> {
    return this.updateTenant.execute(tenantId, parseInput(updateBodySchema, body));
  }
}
