/**
 * Outbox state of a message. Bot replies are stored PENDING before being sent
 * and become SENT once the channel accepted them; inbound messages are SENT.
 */
export enum MessageDeliveryStatus {
  PENDING = 'PENDING',
  SENT = 'SENT',
}
