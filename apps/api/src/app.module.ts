import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './infrastructure/prisma/prisma.module';
import { QueueModule } from './infrastructure/queue/queue.module';
import { AdminModule } from './interfaces/http/admin/admin.module';
import { PortalModule } from './interfaces/http/portal/portal.module';
import { WebhooksModule } from './interfaces/http/webhooks/webhooks.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    QueueModule,
    WebhooksModule,
    AdminModule,
    PortalModule,
  ],
})
export class AppModule {}
