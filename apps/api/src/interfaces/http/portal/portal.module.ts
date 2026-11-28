import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerModule } from '@nestjs/throttler';
import type { Request } from 'express';
import { normalizeEmail } from '../../../domain';
import { ChannelsController } from './channels.controller';
import { TenantsController } from './tenants.controller';
import { PlansController } from './plans.controller';
import { SubscriptionsController } from './subscriptions.controller';
import { ToolsController } from './tools.controller';
import { QuickRepliesController } from './quick-replies.controller';
import { UsersController } from './users.controller';
import { PortalCoreModule } from '../../../infrastructure/core/portal-core.module';
import { AiEngineController } from './ai-engine.controller';
import { BotPlaygroundController } from './bot-playground.controller';
import { AuthController } from './auth.controller';
import { ConversationsController } from './conversations.controller';
import { MetricsController } from './metrics.controller';
import { PortalAccessGuard } from './portal-access.guard';
import { WhatsAppTemplatesController } from './whatsapp-templates.controller';
import { BusinessHoursController } from './business-hours.controller';
import { AutoAssignmentController } from './auto-assignment.controller';
import { TagsController } from './tags.controller';
import { PipelineController } from './pipeline.controller';

const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;

/** Login attempts are tracked per client IP and per (normalized) email. */
function loginEmailTracker(req: Record<string, unknown>): Promise<string> {
  const email = ((req as unknown as Request).body as { email?: unknown } | undefined)?.email;
  return Promise.resolve(typeof email === 'string' ? normalizeEmail(email) : '');
}

/** Admin portal HTTP API (`/portal/*`), consumed by the portal SPA through a same-origin proxy. */
@Module({
  imports: [
    PortalCoreModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('PORTAL_JWT_SECRET'),
        signOptions: { expiresIn: '8h' },
      }),
    }),
    ThrottlerModule.forRoot([
      { name: 'ip', ttl: FIFTEEN_MINUTES_MS, limit: 10 },
      { name: 'email', ttl: FIFTEEN_MINUTES_MS, limit: 5, getTracker: loginEmailTracker },
    ]),
  ],
  controllers: [
    AiEngineController,
    BotPlaygroundController,
    AuthController,
    ConversationsController,
    QuickRepliesController,
    MetricsController,
    ChannelsController,
    TenantsController,
    UsersController,
    ToolsController,
    PlansController,
    SubscriptionsController,
    WhatsAppTemplatesController,
    BusinessHoursController,
    AutoAssignmentController,
    TagsController,
    PipelineController,
  ],
  // Global guard, but it only acts on @PortalController routes.
  providers: [{ provide: APP_GUARD, useClass: PortalAccessGuard }],
})
export class PortalModule {}
