import { Module } from '@nestjs/common';
import { HANDOFF_NOTIFIER_PORT, HandOffToHumanUseCase } from '../../application';
import { PersistenceModule } from '../persistence/persistence.module';
import { PrismaModule } from '../prisma/prisma.module';
import { SecretsModule } from '../shared/secrets.module';
import { WebhookHandoffNotifier } from './webhook-handoff-notifier.adapter';
import { SummaryQueueModule } from '../queue/summary-queue.module';

/**
 * Hand-off to a human: the notifier adapter plus HandOffToHumanUseCase.
 * The use case is wired here (not in CoreModule) because both CoreModule and
 * ToolsModule (escalate_to_human) need it, and CoreModule imports ToolsModule.
 */
@Module({
  imports: [PrismaModule, PersistenceModule, SecretsModule, SummaryQueueModule],
  providers: [{ provide: HANDOFF_NOTIFIER_PORT, useClass: WebhookHandoffNotifier }, HandOffToHumanUseCase],
  exports: [HANDOFF_NOTIFIER_PORT, HandOffToHumanUseCase],
})
export class HandoffModule {}
