import type { QuickReply, QuickReplyInput } from '../portal/quick-reply.read-model';

/** A company's quick replies. A title already used by the company fails with QuickReplyTitleTakenError. */
export interface QuickReplyRepositoryPort {
  /** Sorted by title. */
  list(tenantId: string): Promise<readonly QuickReply[]>;
  count(tenantId: string): Promise<number>;
  create(tenantId: string, input: QuickReplyInput): Promise<QuickReply>;
  /** Null when the company has no quick reply with that id. */
  update(tenantId: string, id: string, input: QuickReplyInput): Promise<QuickReply | null>;
  /** False when the company has no quick reply with that id. */
  remove(tenantId: string, id: string): Promise<boolean>;
}
