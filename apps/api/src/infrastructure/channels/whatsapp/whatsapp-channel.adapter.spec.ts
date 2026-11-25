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
