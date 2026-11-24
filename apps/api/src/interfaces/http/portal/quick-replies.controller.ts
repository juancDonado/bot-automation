import { Body, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { z } from 'zod';
import { ManageQuickRepliesUseCase } from '../../../application';
import type { QuickReply } from '../../../domain';
import { QUICK_REPLY_BODY_MAX, QUICK_REPLY_TITLE_MAX } from '../../../domain';
import { parseInput } from './parse-input.util';
import { PortalAccess, PortalController } from './portal-access.decorator';

const bodySchema = z
  .object({ title: z.string().max(QUICK_REPLY_TITLE_MAX), body: z.string().max(QUICK_REPLY_BODY_MAX) })
  .strict();

type QuickReplyView = Omit<QuickReply, 'updatedAt'> & { readonly updatedAt: string };

function toView(reply: QuickReply): QuickReplyView {
  return { ...reply, updatedAt: reply.updatedAt.toISOString() };
}

/** A company's quick replies for the inbox reply box: whoever can answer customers manages them. */
@PortalController('portal/tenants/:tenantId/quick-replies')
export class QuickRepliesController {
  constructor(private readonly manage: ManageQuickRepliesUseCase) {}

  @Get()
  @PortalAccess('conversations.reply')
  async list(@Param('tenantId') tenantId: string): Promise<{ quickReplies: QuickReplyView[] }> {
    return { quickReplies: (await this.manage.list(tenantId)).map(toView) };
  }

  @Post()
  @PortalAccess('conversations.reply')
  async create(@Param('tenantId') tenantId: string, @Body() body: unknown): Promise<{ quickReply: QuickReplyView }> {
    return { quickReply: toView(await this.manage.create(tenantId, parseInput(bodySchema, body))) };
  }

  @Patch(':quickReplyId')
  @PortalAccess('conversations.reply')
  async update(
    @Param('tenantId') tenantId: string,
    @Param('quickReplyId') quickReplyId: string,
    @Body() body: unknown,
  ): Promise<{ quickReply: QuickReplyView }> {
    return { quickReply: toView(await this.manage.update(tenantId, quickReplyId, parseInput(bodySchema, body))) };
  }

  @Delete(':quickReplyId')
  @HttpCode(204)
  @PortalAccess('conversations.reply')
  async remove(@Param('tenantId') tenantId: string, @Param('quickReplyId') quickReplyId: string): Promise<void> {
    await this.manage.remove(tenantId, quickReplyId);
  }
}
