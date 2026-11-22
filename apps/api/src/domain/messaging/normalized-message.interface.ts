import type { ChannelType } from './message-channel.enum';
import type { MessageDirection } from './message-direction.enum';
import type { MessageContent } from './message-content.type';
import type { MessageDeliveryStatus } from './message-delivery-status.enum';
import type { MessageParticipant } from './message-participant.interface';

/**
 * Channel-agnostic representation of a message. Every ChannelAdapterPort
 * implementation (WhatsApp, Instagram, future channels) must translate its
 * provider-specific payload into this shape before the domain sees it.
 */
export interface NormalizedMessage {
  readonly id: string;
  readonly tenantId: string;
  readonly channel: ChannelType;
  readonly externalConversationId: string;
  readonly externalMessageId: string;
  readonly sender: MessageParticipant;
  readonly direction: MessageDirection;
  readonly content: MessageContent;
  readonly timestamp: Date;
  readonly rawMetadata?: Readonly<Record<string, unknown>>;
  /** Outbox state; absent means SENT (always the case for inbound messages). */
  readonly deliveryStatus?: MessageDeliveryStatus;
  /** For bot replies: externalMessageId of the inbound message being answered. */
  readonly inReplyToExternalMessageId?: string;
  /** Outbound written by a person from the portal; absent = bot (or customer). */
  readonly sentBy?: { readonly userId: string; readonly name: string };
}
