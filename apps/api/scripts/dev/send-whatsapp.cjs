// Sends a signed fake WhatsApp message to the local API, as Meta would.
//
//   node scripts/dev/send-whatsapp.cjs <tenantId> "<message>" [port]     (run from apps/api)
//
// Reads DATABASE_URL and CREDENTIALS_ENCRYPTION_KEY from .env inside this process, decrypts the
// tenant's appSecret and phoneNumberId from the DB and signs the body with them. Never prints
// a secret. The bot's reply shows up in `messages` (inReplyToExternalMessageId = printed id).
const { createHmac } = require('node:crypto');
const path = require('node:path');

try {
  process.loadEnvFile();
} catch {
  // No .env: rely on the environment.
}
const { PrismaClient } = require('@prisma/client');
const { SecretCipher } = require(path.join(process.cwd(), 'dist/infrastructure/shared/secret-cipher'));

async function main() {
  const [tenantId, text, port = process.env.PORT ?? '3010'] = process.argv.slice(2);
  if (!tenantId || !text) throw new Error('Usage: node scripts/dev/send-whatsapp.cjs <tenantId> "<message>" [port]');

  const prisma = new PrismaClient();
  const config = await prisma.tenantChannelConfig.findUnique({
    where: { tenantId_channel: { tenantId, channel: 'WHATSAPP' } },
  });
  await prisma.$disconnect();
  if (!config) throw new Error(`Tenant ${tenantId} has no WhatsApp channel.`);

  const cipher = SecretCipher.fromBase64Key(process.env.CREDENTIALS_ENCRYPTION_KEY ?? '');
  const appSecret = cipher.decrypt(config.credentials.appSecret);
  const phoneNumberId = cipher.decrypt(config.credentials.phoneNumberId);
  const now = Date.now();
  const messageId = `wamid.DEV${now}`;
  const body = JSON.stringify({
    object: 'whatsapp_business_account',
    entry: [
      {
        id: 'test_waba_id',
        changes: [
          {
            field: 'messages',
            value: {
              messaging_product: 'whatsapp',
              metadata: { display_phone_number: '15551234567', phone_number_id: phoneNumberId },
              contacts: [{ profile: { name: 'Prueba local' }, wa_id: '5219977777777' }],
              messages: [
                {
                  from: '5219977777777',
                  id: messageId,
                  timestamp: String(Math.floor(now / 1000)),
                  type: 'text',
                  text: { body: text },
                },
              ],
            },
          },
        ],
      },
    ],
  });
  const signature = `sha256=${createHmac('sha256', appSecret).update(body).digest('hex')}`;
  const response = await fetch(`http://localhost:${port}/webhooks/whatsapp/${tenantId}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Hub-Signature-256': signature },
    body,
  });
  console.log(`HTTP ${response.status} · externalMessageId ${messageId}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
