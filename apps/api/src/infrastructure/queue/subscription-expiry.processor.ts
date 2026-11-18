import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable, type OnModuleInit } from '@nestjs/common';
import type { Job, Queue } from 'bullmq';
import { DeactivateExpiredTenantsUseCase } from '../../application';
import { DEACTIVATE_EXPIRED_JOB, MAINTENANCE_QUEUE, SUBSCRIPTION_EXPIRY_SCHEDULER } from './queue-names.constant';

/** Runs the daily subscription expiry check. */
@Processor(MAINTENANCE_QUEUE)
export class SubscriptionExpiryProcessor extends WorkerHost {
  constructor(private readonly deactivateExpiredTenants: DeactivateExpiredTenantsUseCase) {
    super();
  }

  async process(_job: Job): Promise<{ deactivated: readonly string[] }> {
    return this.deactivateExpiredTenants.execute(new Date());
  }
}

/**
 * Registers the repeatable job once per boot: every day at 06:00 UTC.
 * upsertJobScheduler is idempotent, so several instances or restarts never
 * create duplicate schedules.
 */
@Injectable()
export class SubscriptionExpiryScheduler implements OnModuleInit {
  constructor(@InjectQueue(MAINTENANCE_QUEUE) private readonly queue: Queue) {}

  async onModuleInit(): Promise<void> {
    await this.queue.upsertJobScheduler(
      SUBSCRIPTION_EXPIRY_SCHEDULER,
      { pattern: '0 6 * * *', tz: 'UTC' },
      { name: DEACTIVATE_EXPIRED_JOB },
    );
  }
}
