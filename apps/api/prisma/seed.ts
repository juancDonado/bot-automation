import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ChannelType, OrderStatus, PrismaClient } from '@prisma/client';
import { encryptCredentials, SecretCipher } from '../src/infrastructure/shared/secret-cipher';

const prisma = new PrismaClient();

/** Secrets are stored encrypted, exactly like the portal stores them (needs CREDENTIALS_ENCRYPTION_KEY). */
const cipher = SecretCipher.fromBase64Key(process.env.CREDENTIALS_ENCRYPTION_KEY ?? '');

const TENANT_ID = 'tenant_test_1';
const TENANT_NAME = 'Casa Nébula (demo)';

/**
 * The demo tenant's business knowledge + conduct rules (fictitious online
 * store "Casa Nébula"). Kept as Markdown so it can be edited without touching
 * code: edit the file and re-run `pnpm seed`. This prompt is the main lever on
 * bot behavior (see README "Business knowledge").
 */
const AI_SYSTEM_PROMPT = readFileSync(join(__dirname, 'seed-data', 'demo-store.prompt.md'), 'utf8').trim();

const WHATSAPP_CREDENTIALS = {
  appSecret: 'local_dev_app_secret',
  verifyToken: 'local_dev_verify_token',
  accessToken: 'local_dev_access_token',
  phoneNumberId: 'local_dev_phone_number_id',
};

/**
 * Per-tenant AI tool backed by a local n8n workflow (Phase 4 of the pilot).
 * Override the URL with N8N_LEAD_WEBHOOK_URL (e.g. the /webhook-test/ URL
 * while the n8n editor is listening). The secret is a local placeholder.
 */
const LEAD_WORKFLOW = {
  name: 'registrar_lead',
  description:
    'Registers a sales lead. Call it when the customer shows interest in buying or hiring something, ' +
    "or asks to be contacted by sales, and ONLY once you know the customer's real name and what they " +
    'are interested in. If either is missing, ask for it and wait for the answer before calling. Never ' +
    'invent values or use placeholders such as "Unknown". Register each customer only once per ' +
    "conversation. The customer's phone number is attached automatically: never ask for it.",
  parametersSchema: {
    type: 'object',
    properties: {
      name: { type: 'string', description: "Customer's real name, as they wrote it. Never a placeholder." },
      interest: { type: 'string', description: 'What the customer wants (product, service, plan...).' },
      email: { type: 'string', description: 'Email, only if the customer gave it.' },
      notes: { type: 'string', description: 'Any other relevant detail (budget, timing...).' },
    },
    required: ['name', 'interest'],
    additionalProperties: false,
  },
  webhookUrl: process.env.N8N_LEAD_WEBHOOK_URL ?? 'http://localhost:5678/webhook/registrar-lead',
  webhookSecret: 'local_dev_n8n_secret',
  timeoutMs: 10_000,
  isActive: true,
};

/**
 * Where the demo tenant is notified of hand-offs to a human (Phase 5): a local
 * n8n workflow. Override with N8N_HANDOFF_WEBHOOK_URL. The secret is a local
 * placeholder.
 */
const HANDOFF_WEBHOOK = {
  handoffWebhookUrl: process.env.N8N_HANDOFF_WEBHOOK_URL ?? 'http://localhost:5678/webhook/handoff',
  handoffWebhookSecret: 'local_dev_n8n_secret',
};

/**
 * Local dev seed: one tenant with a WhatsApp channel config and one sample
 * order, matching the shape documented in README's multi-tenancy section.
 * Safe to re-run (upserts). "tenant_test_1" is the id used in the manual
 * webhook curl example there — compute x-hub-signature-256 with
 * WHATSAPP_CREDENTIALS.appSecret to hit it locally.
 */
async function main(): Promise<void> {
  const tenant = {
    name: TENANT_NAME,
    isActive: true,
    aiSystemPrompt: AI_SYSTEM_PROMPT,
    handoffWebhookUrl: HANDOFF_WEBHOOK.handoffWebhookUrl,
    handoffWebhookSecret: cipher.encrypt(HANDOFF_WEBHOOK.handoffWebhookSecret),
  };
  await prisma.tenant.upsert({
    where: { id: TENANT_ID },
    create: { id: TENANT_ID, ...tenant },
    update: tenant,
  });

  await prisma.tenantChannelConfig.upsert({
    where: { tenantId_channel: { tenantId: TENANT_ID, channel: ChannelType.WHATSAPP } },
    create: {
      tenantId: TENANT_ID,
      channel: ChannelType.WHATSAPP,
      credentials: encryptCredentials(WHATSAPP_CREDENTIALS, cipher),
      isActive: true,
    },
    update: {
      credentials: encryptCredentials(WHATSAPP_CREDENTIALS, cipher),
      isActive: true,
    },
  });

  await prisma.order.upsert({
    where: { tenantId_orderCode: { tenantId: TENANT_ID, orderCode: 'ORD-1234' } },
    create: {
      tenantId: TENANT_ID,
      orderCode: 'ORD-1234',
      status: OrderStatus.SHIPPED,
      customerName: 'Jane Doe',
      total: 49.99,
    },
    update: {
      status: OrderStatus.SHIPPED,
      customerName: 'Jane Doe',
      total: 49.99,
    },
  });

  const leadWorkflow = {
    ...LEAD_WORKFLOW,
    webhookSecret: cipher.encrypt(LEAD_WORKFLOW.webhookSecret),
    countsAsLead: true,
  };
  await prisma.tenantWorkflowTool.upsert({
    where: { tenantId_name: { tenantId: TENANT_ID, name: LEAD_WORKFLOW.name } },
    create: { tenantId: TENANT_ID, ...leadWorkflow },
    update: leadWorkflow,
  });

  console.log(
    `Seeded tenant "${TENANT_ID}" (WhatsApp channel config + order "ORD-1234" + workflow tool "${LEAD_WORKFLOW.name}").`,
  );
  console.log(
    `Lead workflow webhook: ${LEAD_WORKFLOW.webhookUrl} (X-Webhook-Secret: "${LEAD_WORKFLOW.webhookSecret}")`,
  );
  console.log(`WhatsApp appSecret for local signature testing: "${WHATSAPP_CREDENTIALS.appSecret}"`);
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
