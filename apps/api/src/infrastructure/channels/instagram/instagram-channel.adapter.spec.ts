import { ChannelDeliveryError, ChannelType, MessageDirection, type TenantChannelContext } from '../../../domain';
import { InstagramChannelAdapter } from './instagram-channel.adapter';
import { toDomainMessageContent } from './instagram-content.mapper';
import type { InstagramMessagingEvent } from './instagram-webhook-payload.type';

const CONTEXT: TenantChannelContext = {
  tenantId: 'tenant_1',
  channel: ChannelType.INSTAGRAM,
  credentials: { accessToken: 'ig-token' },
  aiSystemPrompt: '',
  isActive: true,
};

const event = (message: InstagramMessagingEvent['message'], senderId = 'ig_user_1'): InstagramMessagingEvent => ({
  sender: { id: senderId },
  recipient: { id: 'ig_business' },
  timestamp: 1764000000000,
  message,
});

describe('Instagram content mapper', () => {
  it('reads text', () => {
    expect(toDomainMessageContent(event({ mid: 'm1', text: 'Hola' }))).toEqual({ type: 'TEXT', text: 'Hola' });
  });

  it('reads the first attachment; a file is a document', () => {
    const attachment = (type: string) =>
      event({ mid: 'm1', attachments: [{ type, payload: { url: 'https://cdn/x' } }] });

    expect(toDomainMessageContent(attachment('image'))).toMatchObject({ type: 'IMAGE', mediaUrl: 'https://cdn/x' });
    expect(toDomainMessageContent(attachment('audio'))).toMatchObject({ type: 'AUDIO' });
    expect(toDomainMessageContent(attachment('video'))).toMatchObject({ type: 'VIDEO' });
    expect(toDomainMessageContent(attachment('file'))).toMatchObject({ type: 'DOCUMENT' });
  });

  it('marks as unsupported what it cannot read', () => {
    expect(toDomainMessageContent(event({ mid: 'm1', attachments: [{ type: 'story_mention' }] }))).toEqual({
      type: 'UNSUPPORTED',
      rawType: 'story_mention',
    });
    expect(toDomainMessageContent(event({ mid: 'm1', attachments: [{ type: 'image', payload: {} }] }))).toEqual({
      type: 'UNSUPPORTED',
      rawType: 'image',
    });
    expect(toDomainMessageContent(event(undefined))).toEqual({ type: 'UNSUPPORTED', rawType: 'unknown' });
  });
});

describe('InstagramChannelAdapter.normalizeInbound', () => {
  const adapter = new InstagramChannelAdapter();

  it('turns every message of the webhook into an inbound message of the company', async () => {
    const payload = {
      object: 'instagram',
      entry: [{ messaging: [event({ mid: 'm1', text: 'Hola' }), event({ mid: 'm2', text: '¿Precio?' }, 'ig_user_2')] }],
    };

    const messages = await adapter.normalizeInbound(payload, CONTEXT);

    expect(messages).toHaveLength(2);
    expect(messages[0]).toMatchObject({
      tenantId: 'tenant_1',
      channel: ChannelType.INSTAGRAM,
      externalConversationId: 'ig_user_1',
      externalMessageId: 'm1',
      sender: { externalId: 'ig_user_1' },
      direction: MessageDirection.INBOUND,
      content: { type: 'TEXT', text: 'Hola' },
      timestamp: new Date(1764000000000),
    });
    expect(messages[1]?.externalConversationId).toBe('ig_user_2');
  });

  it('ignores events that are not messages (reads, reactions)', async () => {
    const payload = { entry: [{ messaging: [{ ...event(undefined), read: { mid: 'm1' } }] }] };

    await expect(adapter.normalizeInbound(payload, CONTEXT)).resolves.toEqual([]);
    await expect(adapter.normalizeInbound({}, CONTEXT)).resolves.toEqual([]);
  });

  it("ignores the echo of the business's own messages, so the bot never answers itself", async () => {
    const echo = {
      ...event({ mid: 'm3', text: 'Gracias por escribirnos' }, 'ig_business'),
      recipient: { id: 'ig_user_1' },
    };
    const payload = { entry: [{ messaging: [{ ...echo, message: { ...echo.message, is_echo: true } }] }] };

    await expect(adapter.normalizeInbound(payload, CONTEXT)).resolves.toEqual([]);
  });
});

describe('InstagramChannelAdapter.sendOutbound', () => {
  it('refuses a WhatsApp template without calling Meta: Instagram has none', async () => {
    const fetchSpy = jest.spyOn(globalThis, 'fetch');
    const adapter = new InstagramChannelAdapter();

    await expect(
      adapter.sendOutbound(
        {
          tenantId: 'tenant_1',
          channel: ChannelType.INSTAGRAM,
          externalConversationId: 'ig_user_1',
          recipient: { externalId: 'ig_user_1' },
          content: { type: 'TEMPLATE', name: 'retomar', language: 'es_CO', parameters: {}, text: 'Hola' },
        },
        CONTEXT,
      ),
    ).rejects.toMatchObject(new ChannelDeliveryError('Instagram has no message templates.', false));
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
});
