import { Injectable, Logger } from '@nestjs/common';
import type { HandoffEvent, HandoffNotifierPort } from '../../domain';
import { PrismaService } from '../prisma/prisma.service';
import { SecretCipher } from '../shared/secret-cipher';

const NOTIFY_TIMEOUT_MS = 5_000;

/**
 * POSTs handoff events to the tenant's handoffWebhookUrl (e.g. an n8n
 * workflow that pings the team on Telegram/Slack/email), with the tenant's
 * handoffWebhookSecret in X-Webhook-Secret. Tenants without a URL get no
 * notice. Best effort: every failure is logged, never thrown (see port).
 */
@Injectable()
export class WebhookHandoffNotifier implements HandoffNotifierPort {
  private readonly logger = new Logger(WebhookHandoffNotifier.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly cipher: SecretCipher,
  ) {}

  async notify(event: HandoffEvent): Promise<void> {
    try {
      const tenant = await this.prisma.tenant.findUnique({
        where: { id: event.tenantId },
        select: { handoffWebhookUrl: true, handoffWebhookSecret: true },
      });
      if (!tenant?.handoffWebhookUrl) {
        this.logger.log(`No handoff webhook for tenant ${event.tenantId}; ${event.type} not notified.`);
        return;
      }

      const response = await fetch(tenant.handoffWebhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Webhook-Secret': tenant.handoffWebhookSecret ? this.cipher.decrypt(tenant.handoffWebhookSecret) : '',
        },
        body: JSON.stringify({ ...event, occurredAt: new Date().toISOString() }),
        signal: AbortSignal.timeout(NOTIFY_TIMEOUT_MS),
      });
      if (!response.ok) {
        this.logger.warn(
          `Handoff webhook answered HTTP ${response.status} for ${event.type} (conversation ${event.conversationId}).`,
        );
      }
    } catch (error) {
      this.logger.warn(
        `Handoff notice ${event.type} (conversation ${event.conversationId}) failed: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }
}
