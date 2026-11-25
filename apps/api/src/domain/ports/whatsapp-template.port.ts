import type { MessageTemplate } from '../messaging/message-template';

/**
 * Reads a company's WhatsApp message templates from Meta, live (no copy is kept). Throws
 * ChannelDeliveryError when Meta refuses or cannot be reached; never echoes the access token.
 */
export interface WhatsAppTemplatePort {
  /** Approved templates of the business account in `credentials.businessAccountId`. */
  listApproved(credentials: Readonly<Record<string, string>>): Promise<MessageTemplate[]>;
}
