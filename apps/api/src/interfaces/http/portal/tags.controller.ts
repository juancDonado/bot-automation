import { Body, Delete, Get, HttpCode, Param, Patch, Post, Put } from '@nestjs/common';
import { z } from 'zod';
import {
  ManageConversationTagsUseCase,
  RequestAutoTaggingUseCase,
  SetConversationTagsUseCase,
} from '../../../application';
import {
  type AppliedTag,
  type ConversationTag,
  MAX_TAGS_PER_TENANT,
  TAG_AI_DESCRIPTION_MAX,
  TAG_COLORS,
  TAG_NAME_MAX,
} from '../../../domain';
import { parseInput } from './parse-input.util';
import { PortalAccess, PortalController } from './portal-access.decorator';

const tagSchema = z
  .object({
    name: z.string().max(TAG_NAME_MAX * 2),
    color: z.enum(TAG_COLORS),
    // Left out = unchanged; null or blank = the bot stops using the tag. The domain trims and caps it.
    aiDescription: z
      .string()
      .max(TAG_AI_DESCRIPTION_MAX * 2)
      .nullable()
      .optional(),
  })
  .strict();
const conversationTagsSchema = z
  .object({ tagIds: z.array(z.string().min(1).max(100)).max(MAX_TAGS_PER_TENANT) })
  .strict();

/**
 * A company's tags: everyone who reads conversations sees them, the owner defines them, and any
 * member who answers customers marks them on a conversation.
 */
@PortalController('portal/tenants/:tenantId')
export class TagsController {
  constructor(
    private readonly tags: ManageConversationTagsUseCase,
    private readonly setTags: SetConversationTagsUseCase,
    private readonly autoTag: RequestAutoTaggingUseCase,
  ) {}

  /** Queues the company's recent conversations for the bot to tag (`400 AUTO_TAG_NOT_READY` without descriptions). */
  @Post('tags/auto-tag')
  @HttpCode(200)
  @PortalAccess('tags.manage')
  autoTagExisting(@Param('tenantId') tenantId: string): Promise<{ queued: number }> {
    return this.autoTag.execute(tenantId);
  }

  @Get('tags')
  @PortalAccess('conversations.read')
  async list(@Param('tenantId') tenantId: string): Promise<{ tags: readonly ConversationTag[] }> {
    return { tags: await this.tags.list(tenantId) };
  }

  @Post('tags')
  @PortalAccess('tags.manage')
  async create(@Param('tenantId') tenantId: string, @Body() body: unknown): Promise<{ tag: ConversationTag }> {
    return { tag: await this.tags.create(tenantId, parseInput(tagSchema, body)) };
  }

  @Patch('tags/:tagId')
  @PortalAccess('tags.manage')
  async update(
    @Param('tenantId') tenantId: string,
    @Param('tagId') tagId: string,
    @Body() body: unknown,
  ): Promise<{ tag: ConversationTag }> {
    return { tag: await this.tags.update(tenantId, tagId, parseInput(tagSchema, body)) };
  }

  @Delete('tags/:tagId')
  @HttpCode(204)
  @PortalAccess('tags.manage')
  async remove(@Param('tenantId') tenantId: string, @Param('tagId') tagId: string): Promise<void> {
    await this.tags.remove(tenantId, tagId);
  }

  @Put('conversations/:conversationId/tags')
  @PortalAccess('conversations.reply')
  async setForConversation(
    @Param('tenantId') tenantId: string,
    @Param('conversationId') conversationId: string,
    @Body() body: unknown,
  ): Promise<{ tags: readonly AppliedTag[] }> {
    const { tagIds } = parseInput(conversationTagsSchema, body);
    return { tags: await this.setTags.execute(tenantId, conversationId, tagIds) };
  }
}
