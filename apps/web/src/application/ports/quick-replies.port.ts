import type { QuickReply, QuickReplyInput } from '@/domain/quick-reply';

/** A company's quick replies (any member who can answer customers manages them). */
export interface QuickRepliesPort {
  list(tenantId: string): Promise<readonly QuickReply[]>;
  create(tenantId: string, input: QuickReplyInput): Promise<QuickReply>;
  update(tenantId: string, id: string, input: QuickReplyInput): Promise<QuickReply>;
  remove(tenantId: string, id: string): Promise<void>;
}
