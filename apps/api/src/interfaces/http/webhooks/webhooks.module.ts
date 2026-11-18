import { Module } from '@nestjs/common';
import { CoreModule } from '../../../infrastructure/core/core.module';
import { QueueModule } from '../../../infrastructure/queue/queue.module';
import { WebhooksController } from './webhooks.controller';

@Module({
  imports: [CoreModule, QueueModule],
  controllers: [WebhooksController],
})
export class WebhooksModule {}
