import { Injectable } from '@nestjs/common';
import { Prisma, type QuickReply as QuickReplyRow } from '@prisma/client';
import { QuickReplyTitleTakenError } from '../../application';
import type { QuickReply, QuickReplyInput, QuickReplyRepositoryPort } from '../../domain';
import { PrismaService } from '../prisma/prisma.service';

function toQuickReply(row: QuickReplyRow): QuickReply {
  return { id: row.id, title: row.title, body: row.body, updatedAt: row.updatedAt };
}

@Injectable()
export class PrismaQuickReplyRepository implements QuickReplyRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async list(tenantId: string): Promise<readonly QuickReply[]> {
    const rows = await this.prisma.quickReply.findMany({ where: { tenantId }, orderBy: { title: 'asc' } });
    return rows.map(toQuickReply);
  }

  count(tenantId: string): Promise<number> {
    return this.prisma.quickReply.count({ where: { tenantId } });
  }

  async create(tenantId: string, input: QuickReplyInput): Promise<QuickReply> {
    return toQuickReply(
      await this.titleUnique(input.title, () => this.prisma.quickReply.create({ data: { tenantId, ...input } })),
    );
  }

  async update(tenantId: string, id: string, input: QuickReplyInput): Promise<QuickReply | null> {
    // Scoped by company: an id of another company changes nothing.
    const { count } = await this.titleUnique(input.title, () =>
      this.prisma.quickReply.updateMany({ where: { id, tenantId }, data: input }),
    );
    if (count === 0) return null;
    const row = await this.prisma.quickReply.findUnique({ where: { id } });
    return row ? toQuickReply(row) : null;
  }

  async remove(tenantId: string, id: string): Promise<boolean> {
    const { count } = await this.prisma.quickReply.deleteMany({ where: { id, tenantId } });
    return count > 0;
  }

  private async titleUnique<T>(title: string, run: () => Promise<T>): Promise<T> {
    try {
      return await run();
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new QuickReplyTitleTakenError(title);
      }
      throw error;
    }
  }
}
