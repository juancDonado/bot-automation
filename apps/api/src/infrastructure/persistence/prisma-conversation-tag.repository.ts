import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { TagNameTakenError } from '../../application';
import {
  type ConversationTag,
  type ConversationTagData,
  type ConversationTagRepositoryPort,
  isTagColor,
} from '../../domain';
import { PrismaService } from '../prisma/prisma.service';

const TAG_SELECT = { id: true, name: true, color: true } as const;

function toTag(row: { id: string; name: string; color: string }): ConversationTag {
  return { id: row.id, name: row.name, color: isTagColor(row.color) ? row.color : 'gray' };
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
    return { id: tagId, ...data };
  }

  async remove(tenantId: string, tagId: string): Promise<boolean> {
    const { count } = await this.prisma.conversationTag.deleteMany({ where: { id: tagId, tenantId } });
    return count > 0;
  }

  async setForConversation(conversationId: string, tagIds: readonly string[]): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.conversationTagLink.deleteMany({ where: { conversationId } }),
      this.prisma.conversationTagLink.createMany({ data: tagIds.map((tagId) => ({ conversationId, tagId })) }),
    ]);
  }
}
