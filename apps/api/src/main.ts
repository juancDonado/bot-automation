import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module';
import { trustProxySetting } from './interfaces/http/trust-proxy';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { rawBody: true });
  // Real client IP behind Caddy / the Vite proxy (per-IP login limit).
  app.set('trust proxy', trustProxySetting(process.env.TRUST_PROXY));
  // Portal session cookie (portal_session).
  app.use(cookieParser());
  const port = process.env.PORT ?? 3000;
  await app.listen(port);
}

void bootstrap();
