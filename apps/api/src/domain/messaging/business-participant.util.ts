import type { MessageParticipant } from './message-participant.interface';

/**
 * The tenant's own side of a conversation: the sender of every OUTBOUND
 * message. Its channel-specific account id (WhatsApp phone number id,
 * Instagram account id) is not persisted per message, so the tenant id
 * stands in as a stable identifier.
 */
export function businessParticipant(tenantId: string): MessageParticipant {
  return { externalId: tenantId };
}
