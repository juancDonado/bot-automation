import { verifyMetaSignature } from '../infrastructure/channels/shared/meta-signature.util';
import { buildWhatsAppTextWebhook, parseSimulatorArgs, signMetaBody, SIMULATOR_TEST_NUMBER } from './inbound-simulator';

describe('inbound simulator', () => {
  const NOW = new Date('2026-11-24T15:00:00Z');

  it('builds the text message webhook Meta sends, dated now', () => {
    const payload = buildWhatsAppTextWebhook({
      phoneNumberId: 'phone_1',
      from: '573233936466',
      name: 'Simulador',
      text: 'Hola, ¿tienen envío?',
      now: NOW,
      messageId: 'wamid.SIM1',
    });

    expect(payload).toEqual({
      object: 'whatsapp_business_account',
      entry: [
        {
          id: 'simulator',
          changes: [
            {
              field: 'messages',
              value: {
                messaging_product: 'whatsapp',
                metadata: { display_phone_number: 'simulator', phone_number_id: 'phone_1' },
                contacts: [{ profile: { name: 'Simulador' }, wa_id: '573233936466' }],
                messages: [
                  {
                    from: '573233936466',
                    id: 'wamid.SIM1',
                    timestamp: String(NOW.getTime() / 1000),
                    type: 'text',
                    text: { body: 'Hola, ¿tienen envío?' },
                  },
                ],
              },
            },
          ],
        },
      ],
    });
  });

  it('signs the body the way the webhook verifies it', () => {
    const body = JSON.stringify({ hello: 'world' });

    expect(verifyMetaSignature(body, signMetaBody(body, 'app-secret'), 'app-secret')).toBe(true);
    expect(verifyMetaSignature(body, signMetaBody(body, 'other'), 'app-secret')).toBe(false);
  });

  it('writes from the authorized test number unless told otherwise, on purpose', () => {
    expect(parseSimulatorArgs(['--tenant', 't1', '--text', 'Hola'])).toEqual({
      tenantId: 't1',
      text: 'Hola',
      from: SIMULATOR_TEST_NUMBER,
      name: 'Simulador',
    });
    expect(() => parseSimulatorArgs(['--tenant', 't1', '--text', 'Hola', '--from', '5491100000000'])).toThrow(
      /--allow-real-send/,
    );
    expect(
      parseSimulatorArgs(['--tenant', 't1', '--text', 'Hola', '--from', '5491100000000', '--allow-real-send']).from,
    ).toBe('5491100000000');
  });

  it('asks for what is missing', () => {
    expect(() => parseSimulatorArgs(['--text', 'Hola'])).toThrow(/--tenant/);
    expect(() => parseSimulatorArgs(['--tenant', 't1'])).toThrow(/--text/);
  });
});
