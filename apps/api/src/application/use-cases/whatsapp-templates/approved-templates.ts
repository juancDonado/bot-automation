import { ChannelDeliveryError, type MessageTemplate, type WhatsAppTemplatePort } from '../../../domain';
import { TemplatesNotConfiguredError, TemplatesUnavailableError } from '../../errors/portal.errors';

/**
 * Approved templates of the WhatsApp account in `credentials`: TemplatesNotConfiguredError without
 * its business account id, TemplatesUnavailableError when Meta does not answer.
 */
export async function approvedTemplates(
  port: WhatsAppTemplatePort,
  credentials: Readonly<Record<string, string>>,
): Promise<MessageTemplate[]> {
  if (!credentials.businessAccountId) throw new TemplatesNotConfiguredError();
  try {
    return await port.listApproved(credentials);
  } catch (error) {
    if (error instanceof ChannelDeliveryError) throw new TemplatesUnavailableError();
    throw error;
  }
}
