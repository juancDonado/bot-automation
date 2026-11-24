import { createHmac } from 'node:crypto';

/**
 * The only number the bot may really write to while testing: the simulated customer is this
 * number, so the bot's reply reaches the team's own phone. Override with SIMULATOR_FROM.
 */
export const SIMULATOR_TEST_NUMBER = process.env.SIMULATOR_FROM ?? '573233936466';

export interface SimulatorArgs {
  readonly tenantId: string;
  readonly text: string;
  readonly from: string;
  readonly name: string;
}

const USAGE =
  'Uso: pnpm simulate:inbound --tenant <tenantId> --text "<mensaje>" [--name "<nombre>"] [--from <número> --allow-real-send]';

/** Reads the CLI flags; any sender other than the test number needs --allow-real-send. */
export function parseSimulatorArgs(argv: readonly string[]): SimulatorArgs {
  const value = (flag: string): string | undefined => {
    const index = argv.indexOf(flag);
    return index >= 0 ? argv[index + 1] : undefined;
  };
  const tenantId = value('--tenant');
  const text = value('--text');
  if (!tenantId) throw new Error(`Falta --tenant. ${USAGE}`);
  if (!text?.trim()) throw new Error(`Falta --text. ${USAGE}`);
  const from = (value('--from') ?? SIMULATOR_TEST_NUMBER).replace(/\D/g, '');
  if (from !== SIMULATOR_TEST_NUMBER && !argv.includes('--allow-real-send')) {
    throw new Error(
      `El bot le responde por WhatsApp real a ${from}. Si es a propósito, agregá --allow-real-send; si no, omití --from.`,
    );
  }
  return { tenantId, text: text.trim(), from, name: value('--name') ?? 'Simulador' };
}

/** The webhook Meta sends for one text message (only the fields the adapter reads, plus the envelope). */
export function buildWhatsAppTextWebhook(input: {
  readonly phoneNumberId: string;
  readonly from: string;
  readonly name: string;
  readonly text: string;
  readonly now: Date;
  readonly messageId: string;
}): unknown {
  return {
    object: 'whatsapp_business_account',
    entry: [
      {
        id: 'simulator',
        changes: [
          {
            field: 'messages',
            value: {
              messaging_product: 'whatsapp',
              metadata: { display_phone_number: 'simulator', phone_number_id: input.phoneNumberId },
              contacts: [{ profile: { name: input.name }, wa_id: input.from }],
              messages: [
                {
                  from: input.from,
                  id: input.messageId,
                  timestamp: String(Math.floor(input.now.getTime() / 1000)),
                  type: 'text',
                  text: { body: input.text },
                },
              ],
            },
          },
        ],
      },
    ],
  };
}

/** X-Hub-Signature-256 of a body, as Meta signs it with the app secret. */
export function signMetaBody(rawBody: string, appSecret: string): string {
  return `sha256=${createHmac('sha256', appSecret).update(rawBody, 'utf8').digest('hex')}`;
}
