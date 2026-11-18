import { Body, Get, Param, Post, Put } from '@nestjs/common';
import { z } from 'zod';
import {
  ListPaymentsUseCase,
  RecordPaymentUseCase,
  SetSubscriptionUseCase,
  type SubscriptionDetails,
} from '../../../application';
import type { Payment, User } from '../../../domain';
import { CurrentUser } from './current-user.decorator';
import { parseInput } from './parse-input.util';
import { PortalAccess, PortalController } from './portal-access.decorator';

const isoDate = z
  .string()
  .datetime({ offset: true })
  .transform((value) => new Date(value));

/** 49.9 or "49.90" → "49.90"; the use case checks it is real money. */
const money = z
  .union([z.number().nonnegative(), z.string().trim()])
  .transform((value) => (typeof value === 'number' ? value.toFixed(2) : value));

const setBodySchema = z
  .object({
    planId: z.string().max(100),
    startsAt: isoDate,
    expiresAt: isoDate,
    notes: z.string().max(2000).default(''),
  })
  .strict();

const paymentBodySchema = z
  .object({
    amount: money,
    currency: z.string().trim().toUpperCase(),
    paidAt: isoDate,
    periodFrom: isoDate,
    periodTo: isoDate,
    note: z.string().max(500).default(''),
  })
  .strict();

type PaymentView = Omit<Payment, 'paidAt' | 'periodFrom' | 'periodTo' | 'createdAt'> & {
  readonly paidAt: string;
  readonly periodFrom: string;
  readonly periodTo: string;
  readonly createdAt: string;
};

function toPaymentView(payment: Payment): PaymentView {
  return {
    ...payment,
    paidAt: payment.paidAt.toISOString(),
    periodFrom: payment.periodFrom.toISOString(),
    periodTo: payment.periodTo.toISOString(),
    createdAt: payment.createdAt.toISOString(),
  };
}

/** A company's manual subscription and payments; only the platform admin manages them. */
@PortalController('portal/tenants/:tenantId/subscription')
export class SubscriptionsController {
  constructor(
    private readonly setSubscription: SetSubscriptionUseCase,
    private readonly listPaymentsUseCase: ListPaymentsUseCase,
    private readonly recordPaymentUseCase: RecordPaymentUseCase,
  ) {}

  @Put()
  @PortalAccess('subscription.manage')
  async set(@Param('tenantId') tenantId: string, @Body() body: unknown): Promise<SubscriptionDetails> {
    return this.setSubscription.execute(tenantId, parseInput(setBodySchema, body));
  }

  @Get('payments')
  @PortalAccess('subscription.manage')
  async listPayments(
    @Param('tenantId') tenantId: string,
  ): Promise<{ subscription: SubscriptionDetails | null; payments: PaymentView[] }> {
    const { subscription, payments } = await this.listPaymentsUseCase.execute(tenantId);
    return { subscription, payments: payments.map(toPaymentView) };
  }

  @Post('payments')
  @PortalAccess('subscription.manage')
  async recordPayment(
    @CurrentUser() actor: User,
    @Param('tenantId') tenantId: string,
    @Body() body: unknown,
  ): Promise<SubscriptionDetails & { payment: PaymentView }> {
    const result = await this.recordPaymentUseCase.execute(actor, tenantId, parseInput(paymentBodySchema, body));
    return { ...result, payment: toPaymentView(result.payment) };
  }
}
