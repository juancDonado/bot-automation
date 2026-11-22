import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { EnqueueInboundMessagesUseCase, INBOUND_MESSAGE_QUEUE_PORT } from '../../application';
import { CoreModule } from '../core/core.module';
import { HandoffModule } from '../handoff/handoff.module';
import { PersistenceModule } from '../persistence/persistence.module';
import { PortalCoreModule } from '../core/portal-core.module';
import { BullMqInboundMessageQueue } from './bullmq-inbound-message-queue.adapter';
import { InboundMessageProcessor } from './inbound-message.processor';
import { INBOUND_MESSAGES_QUEUE, MAINTENANCE_QUEUE, SUMMARIES_QUEUE } from './queue-names.constant';
import { SummaryProcessor } from './summary.processor';
import { SubscriptionExpiryProcessor, SubscriptionExpiryScheduler } from './subscription-expiry.processor';

@Module({
  imports: [
    BullModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        connection: new Redis(config.getOrThrow<string>('REDIS_URL'), { maxRetriesPerRequest: null }),
      }),
    }),
    // SUMMARIES_QUEUE is also registered by SummaryQueueModule (the producer, used by HandoffModule);
    // here it backs the worker. Both share the root connection.
    BullModule.registerQueue({ name: INBOUND_MESSAGES_QUEUE }, { name: MAINTENANCE_QUEUE }, { name: SUMMARIES_QUEUE }),
    CoreModule,
    PortalCoreModule,
    // SummaryProcessor injects the hand-off notifier and the conversation repository.
    HandoffModule,
    PersistenceModule,
  ],
  providers: [
    { provide: INBOUND_MESSAGE_QUEUE_PORT, useClass: BullMqInboundMessageQueue },
    EnqueueInboundMessagesUseCase,
    InboundMessageProcessor,
    SubscriptionExpiryProcessor,
    SummaryProcessor,
    SubscriptionExpiryScheduler,
  ],
  exports: [EnqueueInboundMessagesUseCase],
})
export class QueueModule {}
