import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import {
  businessParticipant,
  ChannelDeliveryError,
  type Conversation,
  type MessageContent,
  MessageDeliveryStatus,
  MessageDirection,
  type MessageRepositoryPort,
  type NormalizedMessage,
  type OutboundMessage,
  type TenantChannelContext,
} from '../../domain';
import { MESSAGE_REPOSITORY_PORT } from '../ports/injection-tokens';
import { ChannelAdapterRegistryService } from './channel-adapter-registry.service';

/**
 * Sends a text to the customer on behalf of the business (bot or human agent)
 * through the outbox: the message is stored PENDING before it is sent and
 * flipped to SENT afterwards, so a failed send leaves a record to resend.
 */
@Injectable()
export class ReplySenderService {
  constructor(
    private readonly channelAdapterRegistry: ChannelAdapterRegistryService,
    @Inject(MESSAGE_REPOSITORY_PORT) private readonly messageRepository: MessageRepositoryPort,
  ) {}

  /**
   * `inReplyToExternalMessageId` links a bot reply to the inbound message it
   * answers (that link is what makes inbound job retries idempotent).
   */
  async send(
    tenantContext: TenantChannelContext,
    conversation: Conversation,
    /** Plain text, or other content (a WhatsApp template). */
    content: string | MessageContent,
    inReplyToExternalMessageId?: string,
    /** A person writing from the portal; absent = the bot. */
    sentBy?: { readonly userId: string; readonly name: string },
  ): Promise<NormalizedMessage> {
    const id = randomUUID();
    const pending: NormalizedMessage = {
      id,
      tenantId: tenantContext.tenantId,
      channel: conversation.channel,
      externalConversationId: conversation.externalConversationId,
      // Placeholder until the channel assigns the real id (markSent).
      externalMessageId: `pending:${id}`,
      sender: businessParticipant(tenantContext.tenantId),
      direction: MessageDirection.OUTBOUND,
      content: typeof content === 'string' ? { type: 'TEXT', text: content } : content,
      timestamp: new Date(),
      deliveryStatus: MessageDeliveryStatus.PENDING,
      inReplyToExternalMessageId,
      ...(sentBy ? { sentBy } : {}),
    };

    await this.messageRepository.save(pending);
    if (!sentBy) {
      // Bot replies stay PENDING on failure: the inbound job retry resends them.
      return this.deliver(tenantContext, conversation, pending);
    }
    try {
      return await this.deliver(tenantContext, conversation, pending);
    } catch (error) {
      // Nothing resends a person's message: drop it so it never shows as "sending" forever.
      await this.messageRepository.discard(tenantContext.tenantId, pending.id);
      // A network failure (fetch rejected) is still "the channel did not take it" for the portal.
      if (error instanceof ChannelDeliveryError) throw error;
      throw new ChannelDeliveryError(`Network error: ${error instanceof Error ? error.message : String(error)}`, true);
    }
  }

  /** Sends a stored PENDING message, marks it SENT and returns it as stored. */
  async deliver(
    tenantContext: TenantChannelContext,
    conversation: Conversation,
    message: NormalizedMessage,
  ): Promise<NormalizedMessage> {
    const adapter = this.channelAdapterRegistry.resolve(conversation.channel);
    const outbound: OutboundMessage = {
      tenantId: tenantContext.tenantId,
      channel: conversation.channel,
      externalConversationId: conversation.externalConversationId,
      recipient: conversation.contact,
      content: message.content,
      inReplyToExternalMessageId: message.inReplyToExternalMessageId,
      formatMarkdown: !message.sentBy,
    };

    const result = await adapter.sendOutbound(outbound, tenantContext);
    await this.messageRepository.markSent(tenantContext.tenantId, message.id, result);
    return {
      ...message,
      externalMessageId: result.externalMessageId,
      timestamp: result.sentAt,
      deliveryStatus: MessageDeliveryStatus.SENT,
    };
  }
}
