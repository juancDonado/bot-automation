import { ChannelDeliveryError } from '../../../domain';
import { GraphApiTemplateGateway } from './graph-api-template-gateway';

const CREDENTIALS = { businessAccountId: 'waba_1', accessToken: 'secret-token-123' };

function metaTemplate(overrides: Record<string, unknown> = {}) {
  return {
    name: 'retomar',
    language: 'es_CO',
    category: 'UTILITY',
    status: 'APPROVED',
    components: [
      { type: 'HEADER', format: 'TEXT', text: 'Hola de nuevo' },
      { type: 'BODY', text: 'Hola {{1}}, ¿seguimos con tu pedido {{2}}?' },
      { type: 'FOOTER', text: 'Tienda X' },
      { type: 'BUTTONS', buttons: [{ type: 'QUICK_REPLY', text: 'Sí' }] },
    ],
    ...overrides,
  };
}

function respondWith(...pages: unknown[]) {
  const spy = jest.spyOn(globalThis, 'fetch');
  for (const page of pages) {
    spy.mockResolvedValueOnce(new Response(JSON.stringify(page), { status: 200 }));
  }
  return spy;
}

describe('GraphApiTemplateGateway', () => {
  const gateway = new GraphApiTemplateGateway();
  afterEach(() => jest.restoreAllMocks());

  it('asks Meta for the approved templates of the business account', async () => {
    const spy = respondWith({ data: [] });

    await gateway.listApproved(CREDENTIALS);

    const [url, init] = spy.mock.calls[0] ?? [];
    if (typeof url !== 'string') throw new Error('expected a string URL');
    expect(url).toContain('/waba_1/message_templates?');
    expect(url).toContain('status=APPROVED');
    expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer secret-token-123');
  });

  it('reads header, body, footer, buttons and variables of a template it can send', async () => {
    respondWith({ data: [metaTemplate()] });

    await expect(gateway.listApproved(CREDENTIALS)).resolves.toEqual([
      {
        name: 'retomar',
        language: 'es_CO',
        category: 'UTILITY',
        header: 'Hola de nuevo',
        body: 'Hola {{1}}, ¿seguimos con tu pedido {{2}}?',
        footer: 'Tienda X',
        buttons: ['Sí'],
        variables: ['1', '2'],
        supported: true,
      },
    ]);
  });

  it.each([
    [
      'a media header',
      {
        components: [
          { type: 'HEADER', format: 'IMAGE' },
          { type: 'BODY', text: 'Hola' },
        ],
      },
    ],
    [
      'a header with variables',
      {
        components: [
          { type: 'HEADER', format: 'TEXT', text: 'Hola {{1}}' },
          { type: 'BODY', text: 'x' },
        ],
      },
    ],
    [
      'a button with a variable URL',
      {
        components: [
          { type: 'BODY', text: 'Hola' },
          { type: 'BUTTONS', buttons: [{ type: 'URL', text: 'Ver', url: 'https://x.co/{{1}}' }] },
        ],
      },
    ],
    ['an authentication code', { category: 'AUTHENTICATION' }],
    [
      'a carousel',
      {
        components: [
          { type: 'BODY', text: 'Hola' },
          { type: 'CAROUSEL', cards: [] },
        ],
      },
    ],
  ])('marks a template with %s as not supported yet', async (_label, overrides) => {
    respondWith({ data: [metaTemplate(overrides)] });

    const [template] = await gateway.listApproved(CREDENTIALS);

    expect(template?.supported).toBe(false);
  });

  it('keeps a button with a fixed URL', async () => {
    respondWith({
      data: [
        metaTemplate({
          components: [
            { type: 'BODY', text: 'Hola' },
            { type: 'BUTTONS', buttons: [{ type: 'URL', text: 'Ver tienda', url: 'https://x.co' }] },
          ],
        }),
      ],
    });

    await expect(gateway.listApproved(CREDENTIALS)).resolves.toMatchObject([
      { buttons: ['Ver tienda'], supported: true },
    ]);
  });

  it('follows the next pages', async () => {
    const spy = respondWith(
      { data: [metaTemplate({ name: 'uno' })], paging: { next: 'https://graph.facebook.com/next-page' } },
      { data: [metaTemplate({ name: 'dos' })] },
    );

    const templates = await gateway.listApproved(CREDENTIALS);

    expect(templates.map((template) => template.name)).toEqual(['uno', 'dos']);
    expect(spy.mock.calls[1]?.[0]).toBe('https://graph.facebook.com/next-page');
  });

  it('reports a refusal of Meta without the access token', async () => {
    jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: { message: 'Invalid token secret-token-123' } }), { status: 401 }),
      );

    const error = (await gateway.listApproved(CREDENTIALS).catch((caught: unknown) => caught)) as ChannelDeliveryError;

    expect(error).toBeInstanceOf(ChannelDeliveryError);
    expect(error.retryable).toBe(false);
    expect(error.message).not.toContain('secret-token-123');
  });
});
