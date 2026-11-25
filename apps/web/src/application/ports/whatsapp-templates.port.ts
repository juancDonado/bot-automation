import type { MessageTemplate } from '@/domain/message-template';

/** A company's approved WhatsApp templates, read from Meta when someone is about to send one. */
export interface WhatsAppTemplatesPort {
  list(tenantId: string): Promise<readonly MessageTemplate[]>;
}
