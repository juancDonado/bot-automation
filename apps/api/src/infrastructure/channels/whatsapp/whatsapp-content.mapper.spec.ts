import { ChannelType, type TenantChannelContext } from '../../../domain';
import { toDomainMessageContent } from './whatsapp-content.mapper';
import type { WhatsAppInboundMessage } from './whatsapp-webhook-payload.type';

const CONTEXT: TenantChannelContext = {
  tenantId: 'tenant_1',
  channel: ChannelType.WHATSAPP,
  credentials: { accessToken: 'wa-token', phoneNumberId: 'phone_1' },
  aiSystemPrompt: '',
  isActive: true,
};

const message = (fields: Partial<WhatsAppInboundMessage> & { type: string }): WhatsAppInboundMessage => ({
  id: 'wamid.1',
  from: '573000000000',
  timestamp: '1764000000',
  ...fields,
});

describe('WhatsApp content mapper', () => {
  let fetchMock: jest.SpyInstance;

  beforeEach(() => {
    fetchMock = jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify({ url: 'https://lookaside.example/media/1' }), { status: 200 }));
  });
  afterEach(() => fetchMock.mockRestore());

  it('reads a text message', async () => {
    await expect(toDomainMessageContent(message({ type: 'text', text: { body: 'Hola' } }), CONTEXT)).resolves.toEqual({
      type: 'TEXT',
      text: 'Hola',
    });
  });

  it('keeps the link and caption of media that already has one', async () => {
    const image = { link: 'https://cdn.example/a.jpg', mime_type: 'image/jpeg', caption: 'Mi pedido' };

    await expect(toDomainMessageContent(message({ type: 'image', image }), CONTEXT)).resolves.toEqual({
      type: 'IMAGE',
      mediaUrl: 'https://cdn.example/a.jpg',
      mimeType: 'image/jpeg',
      caption: 'Mi pedido',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('asks the Graph API for the download URL of media that only has an id, with the company token', async () => {
    const document = { id: 'media_9', mime_type: 'application/pdf', caption: 'factura.pdf' };

    const content = await toDomainMessageContent(message({ type: 'document', document }), CONTEXT);

    expect(content).toEqual({
      type: 'DOCUMENT',
      mediaUrl: 'https://lookaside.example/media/1',
      mimeType: 'application/pdf',
      caption: 'factura.pdf',
    });
    const [url, init] = fetchMock.mock.calls[0] as [string, { headers: Record<string, string> }];
    expect(url).toMatch(/\/media_9$/);
    expect(init.headers.Authorization).toBe('Bearer wa-token');
  });

  it('fails when Meta does not give the download URL', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 404 }));

    await expect(
      toDomainMessageContent(message({ type: 'audio', audio: { id: 'media_9', mime_type: 'audio/ogg' } }), CONTEXT),
    ).rejects.toThrow('media_9: HTTP 404');
  });

  it('reads a location and the chosen option of a button or a list', async () => {
    const location = { latitude: 4.6, longitude: -74.08, name: 'Bogotá' };
    await expect(toDomainMessageContent(message({ type: 'location', location }), CONTEXT)).resolves.toEqual({
      type: 'LOCATION',
      latitude: 4.6,
      longitude: -74.08,
      label: 'Bogotá',
    });

    const button = { button_reply: { id: 'yes', title: 'Sí' } };
    await expect(
      toDomainMessageContent(message({ type: 'interactive', interactive: button }), CONTEXT),
    ).resolves.toEqual({ type: 'INTERACTIVE', interactiveId: 'yes', title: 'Sí' });
    const list = { list_reply: { id: 'size_m', title: 'Talla M' } };
    await expect(toDomainMessageContent(message({ type: 'interactive', interactive: list }), CONTEXT)).resolves.toEqual(
      {
        type: 'INTERACTIVE',
        interactiveId: 'size_m',
        title: 'Talla M',
      },
    );
  });

  it('marks as unsupported what it cannot read, instead of failing', async () => {
    await expect(toDomainMessageContent(message({ type: 'sticker' }), CONTEXT)).resolves.toEqual({
      type: 'UNSUPPORTED',
      rawType: 'sticker',
    });
    await expect(toDomainMessageContent(message({ type: 'image' }), CONTEXT)).resolves.toEqual({
      type: 'UNSUPPORTED',
      rawType: 'image',
    });
    await expect(toDomainMessageContent(message({ type: 'interactive', interactive: {} }), CONTEXT)).resolves.toEqual({
      type: 'UNSUPPORTED',
      rawType: 'interactive',
    });
  });
});
