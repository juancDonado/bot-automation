import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { TagNameTakenError } from '../../application';
import {
  type AutoTagState,
  type ConversationTag,
  type ConversationTagData,
  type ConversationTagRepositoryPort,
  isTagColor,
} from '../../domain';
import { PrismaService } from '../prisma/prisma.service';

const TAG_SELECT = { id: true, name: true, color: true, aiDescription: true } as const;

export function toTag(row: { id: string; name: string; color: string; aiDescription: string | null }): ConversationTag {
  return {
    id: row.id,
    name: row.name,
    color: isTagColor(row.color) ? row.color : 'gray',
    aiDescription: row.aiDescription,
  };
}

function isNameTaken(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

@Injectable()
export class PrismaConversationTagRepository implements ConversationTagRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async list(tenantId: string): Promise<readonly ConversationTag[]> {
    const rows = await this.prisma.conversationTag.findMany({
      where: { tenantId },
      orderBy: { name: 'asc' },
      select: { ...TAG_SELECT, _count: { select: { links: true } } },
    });
    return rows.map((row) => ({ ...toTag(row), conversationCount: row._count.links }));
  }

  async listForAutoTagging(tenantId: string): Promise<readonly ConversationTag[]> {
    const rows = await this.prisma.conversationTag.findMany({
      where: { tenantId, aiDescription: { not: null } },
      orderBy: { name: 'asc' },
      select: TAG_SELECT,
    });
    return rows.map(toTag);
  }

  count(tenantId: string): Promise<number> {
    return this.prisma.conversationTag.count({ where: { tenantId } });
  }

  async create(tenantId: string, data: ConversationTagData): Promise<ConversationTag> {
    try {
      return toTag(await this.prisma.conversationTag.create({ data: { tenantId, ...data }, select: TAG_SELECT }));
    } catch (error) {
      if (isNameTaken(error)) throw new TagNameTakenError(data.name);
      throw error;
    }
  }

  async update(tenantId: string, tagId: string, data: ConversationTagData): Promise<ConversationTag | null> {
    try {
      const { count } = await this.prisma.conversationTag.updateMany({ where: { id: tagId, tenantId }, data });
      if (count === 0) return null;
    } catch (error) {
      if (isNameTaken(error)) throw new TagNameTakenError(data.name);
      throw error;
    }
    const row = await this.prisma.conversationTag.findFirst({ where: { id: tagId, tenantId }, select: TAG_SELECT });
    return row ? toTag(row) : null;
  }

  async remove(tenantId: string, tagId: string): Promise<boolean> {
    const { count } = await this.prisma.conversationTag.deleteMany({ where: { id: tagId, tenantId } });
    return count > 0;
  }

  async autoTagState(conversationId: string): Promise<AutoTagState | null> {
    const row = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
      select: { autoTaggedAt: true, tagDismissals: { select: { tagId: true } } },
    });
    if (!row) return null;
    return { autoTaggedAt: row.autoTaggedAt, dismissedTagIds: row.tagDismissals.map(({ tagId }) => tagId) };
  }

  async addBotTags(conversationId: string, tagIds: readonly string[], at: Date): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      if (tagIds.length > 0) {
        await tx.conversationTagLink.createMany({
          data: tagIds.map((tagId) => ({ conversationId, tagId, source: 'BOT' as const })),
          skipDuplicates: true,
        });
      }
      await tx.conversation.update({ where: { id: conversationId }, data: { autoTaggedAt: at } });
    });
  }

  async recentConversationIds(tenantId: string, since: Date, limit: number): Promise<readonly string[]> {
    const rows = await this.prisma.conversation.findMany({
      where: { tenantId, lastMessageAt: { gte: since } },
      orderBy: { lastMessageAt: 'desc' },
      take: limit,
      select: { id: true },
    });
    return rows.map(({ id }) => id);
  }

  async setForConversation(conversationId: string, tagIds: readonly string[]): Promise<readonly string[]> {
    return this.prisma.$transaction(async (tx) => {
      const current = await tx.conversationTagLink.findMany({
        where: { conversationId },
        select: { tagId: true, source: true },
      });
      const leaving = current.filter((link) => !tagIds.includes(link.tagId));
      const arriving = tagIds.filter((tagId) => !current.some((link) => link.tagId === tagId));

      if (leaving.length > 0) {
        await tx.conversationTagLink.deleteMany({
          where: { conversationId, tagId: { in: leaving.map((link) => link.tagId) } },
        });
      }
      // Whoever put it, a tag a person takes off stays off: the bot never puts it back.
      if (leaving.length > 0) {
        await tx.conversationTagDismissal.createMany({
          data: leaving.map(({ tagId }) => ({ conversationId, tagId })),
          skipDuplicates: true,
        });
      }
      if (arriving.length > 0) {
        await tx.conversationTagLink.createMany({
          data: arriving.map((tagId) => ({ conversationId, tagId, source: 'USER' as const })),
          skipDuplicates: true,
        });
      }
      if (tagIds.length > 0) {
        await tx.conversationTagDismissal.deleteMany({ where: { conversationId, tagId: { in: [...tagIds] } } });
      }
      return current.filter((link) => link.source === 'BOT' && tagIds.includes(link.tagId)).map((link) => link.tagId);
    });
  }
}
