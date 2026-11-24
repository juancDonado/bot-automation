import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { decryptCredentials, SecretCipher } from '../infrastructure/shared/secret-cipher';
import { buildWhatsAppTextWebhook, parseSimulatorArgs, signMetaBody } from './inbound-simulator';

/**
 * `pnpm simulate:inbound --tenant <id> --text "<mensaje>"` — sends the local API the same signed
 * webhook Meta would for a WhatsApp text message, dated now, so the whole flow runs (signature,
 * queue, AI, reply) without Meta. The bot's reply goes out through the real WhatsApp API to the
 * simulated sender: by default the authorized test number. Prints no secrets.
 */
async function main(): Promise<void> {
  try {
    process.loadEnvFile(); // .env of the cwd; variables already set win.
  } catch {
    // No .env file: rely on the environment.
  }
  const args = parseSimulatorArgs(process.argv.slice(2));
  const cipher = SecretCipher.fromBase64Key(process.env.CREDENTIALS_ENCRYPTION_KEY ?? '');
  const prisma = new PrismaClient();
  try {
    const config = await prisma.tenantChannelConfig.findFirst({
      where: { tenantId: args.tenantId, channel: 'WHATSAPP' },
    });
    if (!config) throw new Error(`La empresa ${args.tenantId} no tiene configurado WhatsApp.`);
    const credentials = decryptCredentials(config.credentials as Record<string, string>, cipher);
    if (!credentials.appSecret || !credentials.phoneNumberId) {
      throw new Error('Al canal de WhatsApp le faltan el app secret o el phone number ID.');
    }

    const body = JSON.stringify(
      buildWhatsAppTextWebhook({
        phoneNumberId: credentials.phoneNumberId,
        from: args.from,
        name: args.name,
        text: args.text,
        now: new Date(),
        messageId: `wamid.SIM.${randomUUID()}`,
      }),
    );
    const apiBase = process.env.SIMULATOR_API_URL ?? `http://localhost:${process.env.PORT ?? 3000}`;
    const response = await fetch(`${apiBase}/webhooks/whatsapp/${encodeURIComponent(args.tenantId)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Hub-Signature-256': signMetaBody(body, credentials.appSecret) },
      body,
    });
    if (!response.ok) {
      throw new Error(`La API respondió ${response.status}: ${(await response.text()).slice(0, 300)}`);
    }
    console.log(
      `Mensaje de ${args.name} (${args.from}) entregado a ${args.tenantId}. El bot responde en unos segundos: miralo en Conversaciones.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
