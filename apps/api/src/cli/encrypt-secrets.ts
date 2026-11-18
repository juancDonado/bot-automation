import 'reflect-metadata';
import { PrismaClient } from '@prisma/client';
import { encryptCredentials, SecretCipher } from '../infrastructure/shared/secret-cipher';

/**
 * `pnpm secrets:encrypt` — encrypts the secrets stored before encryption
 * existed (channel credentials, handoff webhook secrets, workflow tool
 * secrets). Idempotent: values already prefixed `enc:v1:` are skipped.
 * Prints counts only, never values. Needs CREDENTIALS_ENCRYPTION_KEY.
 */
async function main(): Promise<void> {
  try {
    process.loadEnvFile(); // .env of the cwd; variables already set win.
  } catch {
    // No .env file: rely on the environment.
  }
  const cipher = SecretCipher.fromBase64Key(process.env.CREDENTIALS_ENCRYPTION_KEY ?? '');
  const prisma = new PrismaClient();
  try {
    let channels = 0;
    for (const row of await prisma.tenantChannelConfig.findMany()) {
      const credentials = row.credentials as Record<string, string>;
      const plain = Object.fromEntries(Object.entries(credentials).filter(([, value]) => !cipher.isEncrypted(value)));
      if (Object.keys(plain).length === 0) continue;
      await prisma.tenantChannelConfig.update({
        where: { id: row.id },
        data: { credentials: { ...credentials, ...encryptCredentials(plain, cipher) } },
      });
      channels += 1;
    }

    let tenants = 0;
    for (const row of await prisma.tenant.findMany({ where: { handoffWebhookSecret: { not: null } } })) {
      if (!row.handoffWebhookSecret || cipher.isEncrypted(row.handoffWebhookSecret)) continue;
      await prisma.tenant.update({
        where: { id: row.id },
        data: { handoffWebhookSecret: cipher.encrypt(row.handoffWebhookSecret) },
      });
      tenants += 1;
    }

    let tools = 0;
    for (const row of await prisma.tenantWorkflowTool.findMany()) {
      if (cipher.isEncrypted(row.webhookSecret)) continue;
      await prisma.tenantWorkflowTool.update({
        where: { id: row.id },
        data: { webhookSecret: cipher.encrypt(row.webhookSecret) },
      });
      tools += 1;
    }

    console.log(`Encrypted: ${channels} channel configs, ${tenants} handoff webhook secrets, ${tools} tool secrets.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
