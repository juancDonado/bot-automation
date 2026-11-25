import { ChannelType, MessageDirection, type TenantChannelContext } from '../../../domain';
import { WhatsAppChannelAdapter } from './whatsapp-channel.adapter';

const CONTEXT: TenantChannelContext = {
  tenantId: 'tenant_1',
  channel: ChannelType.WHATSAPP,
  credentials: { accessToken: 'wa-token', phoneNumberId: 'phone_1' },
  aiSystemPrompt: '',
  isActive: true,
};

const text = (id: string, from: string, body: string) => ({
  id,
  from,
  timestamp: '1764000000',
  type: 'text',
  text: { body },
});

describe('WhatsAppChannelAdapter.normalizeInbound', () => {
  const adapter = new WhatsAppChannelAdapter();

  it('turns every message of the webhook into an inbound message of the company, with the sender name', async () => {
    const payload = {
      object: 'whatsapp_business_account',
      entry: [
        {
          changes: [
            {
              field: 'messages',
              value: {
                contacts: [{ wa_id: '573000000001', profile: { name: 'Laura Gómez' } }],
                messages: [text('wamid.1', '573000000001', 'Hola'), text('wamid.2', '573000000002', '¿Envían?')],
              },
            },
          ],
        },
      ],
    };

    const messages = await adapter.normalizeInbound(payload, CONTEXT);

    expect(messages).toHaveLength(2);
    expect(messages[0]).toMatchObject({
      tenantId: 'tenant_1',
      channel: ChannelType.WHATSAPP,
      externalConversationId: '573000000001',
      externalMessageId: 'wamid.1',
      sender: { externalId: '573000000001', displayName: 'Laura Gómez' },
      direction: MessageDirection.INBOUND,
      content: { type: 'TEXT', text: 'Hola' },
      timestamp: new Date(1764000000 * 1000),
    });
    // A sender WhatsApp sends no profile for has no name, not someone else's.
    expect(messages[1]?.sender).toEqual({ externalId: '573000000002', displayName: undefined });
    expect(messages[0]?.id).not.toBe(messages[1]?.id);
  });

  it('ignores delivery and read notices, which carry no messages', async () => {
    const statuses = {
      entry: [{ changes: [{ value: { statuses: [{ id: 'wamid.9', status: 'read' }] } }] }],
    };

    await expect(adapter.normalizeInbound(statuses, CONTEXT)).resolves.toEqual([]);
    await expect(adapter.normalizeInbound({}, CONTEXT)).resolves.toEqual([]);
  });
});

describe('WhatsAppChannelAdapter.sendOutbound — templates', () => {
  const adapter = new WhatsAppChannelAdapter();
  afterEach(() => jest.restoreAllMocks());

  async function sentBody(parameters: Record<string, string>): Promise<Record<string, unknown>> {
    const spy = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify({ messages: [{ id: 'wamid.t1' }] }), { status: 200 }));
    await adapter.sendOutbound(
      {
        tenantId: 'tenant_1',
        channel: ChannelType.WHATSAPP,
        externalConversationId: '573000000000',
        recipient: { externalId: '573000000000' },
        content: { type: 'TEMPLATE', name: 'retomar', language: 'es_CO', parameters, text: 'irrelevante' },
      },
      CONTEXT,
    );
    const body = spy.mock.calls[0]?.[1]?.body;
    if (typeof body !== 'string') throw new Error('expected a JSON body');
    return JSON.parse(body) as Record<string, unknown>;
  }

  it('sends numbered variables in their order', async () => {
    expect(await sentBody({ 2: 'A-12', 1: 'Ana' })).toMatchObject({
      to: '573000000000',
      type: 'template',
      template: {
        name: 'retomar',
        language: { code: 'es_CO' },
        components: [
          {
            type: 'body',
            parameters: [
              { type: 'text', text: 'Ana' },
              { type: 'text', text: 'A-12' },
            ],
          },
        ],
      },
    });
  });

  it('sends named variables by their name', async () => {
    expect(await sentBody({ nombre: 'Ana' })).toMatchObject({
      template: {
        components: [{ type: 'body', parameters: [{ type: 'text', parameter_name: 'nombre', text: 'Ana' }] }],
      },
    });
  });

  it('sends a template without variables with no components', async () => {
    const body = await sentBody({});

    expect(body.template).toEqual({ name: 'retomar', language: { code: 'es_CO' } });
  });
});
