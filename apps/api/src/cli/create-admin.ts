import 'reflect-metadata';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { CreateFirstAdminUseCase } from '../application';
import { AuthModule } from '../infrastructure/auth/auth.module';
import { PersistenceModule } from '../infrastructure/persistence/persistence.module';
import { PrismaModule } from '../infrastructure/prisma/prisma.module';

/**
 * `pnpm admin:create` — creates the first platform admin of the portal.
 * Reads ADMIN_EMAIL, ADMIN_NAME and ADMIN_PASSWORD from the environment.
 */
@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true }), PrismaModule, PersistenceModule, AuthModule],
  providers: [CreateFirstAdminUseCase],
})
class CreateAdminCliModule {}

async function main(): Promise<void> {
  const email = process.env.ADMIN_EMAIL ?? '';
  const name = process.env.ADMIN_NAME ?? '';
  const password = process.env.ADMIN_PASSWORD ?? '';
  if (!email || !name || !password) {
    throw new Error('Set ADMIN_EMAIL, ADMIN_NAME and ADMIN_PASSWORD.');
  }

  const app = await NestFactory.createApplicationContext(CreateAdminCliModule, { logger: ['error', 'warn'] });
  try {
    const admin = await app.get(CreateFirstAdminUseCase).execute({ email, name, password });
    console.log(`Platform admin created: ${admin.email} (${admin.id}).`);
  } finally {
    await app.close();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
