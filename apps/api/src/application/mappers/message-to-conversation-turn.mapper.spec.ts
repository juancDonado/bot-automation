import { ChannelType, MessageDirection, type MessageContent, type NormalizedMessage } from '../../domain';
import { toConversationTurn } from './message-to-conversation-turn.mapper';

const message = (content: MessageContent, direction = MessageDirection.INBOUND): NormalizedMessage => ({
  id: 'msg_1',
  tenantId: 'tenant_1',
  channel: ChannelType.WHATSAPP,
  externalConversationId: '573000000000',
  externalMessageId: 'wamid.1',
  sender: { externalId: '573000000000' },
  direction,
  content,
  timestamp: new Date('2026-11-24T15:00:00Z'),
});

describe('toConversationTurn', () => {
  it('is the user for what the customer wrote and the assistant for what the business sent', () => {
    expect(toConversationTurn(message({ type: 'TEXT', text: 'Hola' }))).toEqual({ role: 'USER', content: 'Hola' });
    expect(toConversationTurn(message({ type: 'TEXT', text: '¡Hola!' }, MessageDirection.OUTBOUND))).toEqual({
      role: 'ASSISTANT',
      content: '¡Hola!',
    });
  });

  it('gives the AI the text a template sent', () => {
    const template = {
      type: 'TEMPLATE',
      name: 'retomar',
      language: 'es_CO',
      parameters: {},
      text: 'Hola Ana',
    } as const;

    expect(toConversationTurn(message(template, MessageDirection.OUTBOUND))).toEqual({
      role: 'ASSISTANT',
      content: 'Hola Ana',
    });
  });

  it('gives the AI the caption of an attachment, or says what kind it is', () => {
    const image = { type: 'IMAGE', mediaUrl: 'https://cdn/x', mimeType: 'image/jpeg' } as const;

    expect(toConversationTurn(message({ ...image, caption: 'Mi pedido llegó roto' })).content).toBe(
      'Mi pedido llegó roto',
    );
    expect(toConversationTurn(message(image)).content).toBe('[image attachment]');
    expect(
      toConversationTurn(message({ type: 'DOCUMENT', mediaUrl: 'https://cdn/f', mimeType: 'application/pdf' })).content,
    ).toBe('[document attachment]');
  });

  it('describes locations, chosen options and unsupported messages', () => {
    expect(
      toConversationTurn(message({ type: 'LOCATION', latitude: 4.6, longitude: -74.08, label: 'Bogotá' })).content,
    ).toBe('Bogotá');
    expect(toConversationTurn(message({ type: 'LOCATION', latitude: 4.6, longitude: -74.08 })).content).toBe(
      '[location: 4.6, -74.08]',
    );
    expect(toConversationTurn(message({ type: 'INTERACTIVE', interactiveId: 'yes', title: 'Sí' })).content).toBe('Sí');
    expect(toConversationTurn(message({ type: 'UNSUPPORTED', rawType: 'sticker' })).content).toBe(
      '[unsupported message: sticker]',
    );
  });
});
