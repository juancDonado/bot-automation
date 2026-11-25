import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { fromIsoDay, todayIn, toIsoDay } from '@/domain/dates';
import { browserTimeZone } from '@/domain/period';
import { isMoney } from '@/domain/money';
import { defaultPaymentPeriod, type PaymentInput, type SubscriptionDetails } from '@/domain/subscription';
import { Field } from '@/ui/components/field';
import { FormAlert } from '@/ui/components/form-alert';
import { Button } from '@/ui/components/ui/button';
import { Dialog, DialogActions } from '@/ui/components/ui/dialog';
import { Input } from '@/ui/components/ui/input';
import { applyApiError } from '@/ui/lib/form-errors';
import { TENANTS_KEY } from '@/ui/query-keys';
import { useServices } from '@/ui/services-context';

import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';

function paymentSchema(t: TFunction) {
  const day = z.string().refine((value) => fromIsoDay(value) !== null, t('companies.form.dateRequired'));
  return z
    .object({
      amount: z.string().trim().refine(isMoney, t('companies.payments.amountInvalid')),
      currency: z
        .string()
        .trim()
        .toUpperCase()
        .regex(/^[A-Z]{3}$/, t('companies.payments.currencyInvalid')),
      paidAt: day,
      periodFrom: day,
      periodTo: day,
      note: z.string().max(500, t('users.form.maxLength', { count: 500 })),
    })
    .refine((values) => values.periodTo > values.periodFrom, {
      path: ['periodTo'],
      message: t('companies.payments.afterPeriodStart'),
    });
}
type PaymentForm = z.infer<ReturnType<typeof paymentSchema>>;

interface RecordPaymentDialogProps {
  tenantId: string;
  subscription: SubscriptionDetails;
  /** Price and currency of the subscription's plan, to propose as the amount. */
  plan: { monthlyPrice: string; currency: string } | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function defaults(subscription: SubscriptionDetails, plan: RecordPaymentDialogProps['plan']): PaymentForm {
  const today = todayIn(new Date(), browserTimeZone());
  const { periodFrom, periodTo } = defaultPaymentPeriod(subscription.expiresAt, today);
  return {
    amount: plan?.monthlyPrice ?? '',
    currency: plan?.currency ?? 'USD',
    paidAt: toIsoDay(today),
    periodFrom: toIsoDay(periodFrom),
    periodTo: toIsoDay(periodTo),
    note: '',
  };
}

function toInput(values: PaymentForm): PaymentInput {
  const date = (value: string): Date => fromIsoDay(value) ?? new Date(NaN);
  return {
    amount: values.amount,
    currency: values.currency,
    paidAt: date(values.paidAt),
    periodFrom: date(values.periodFrom),
    periodTo: date(values.periodTo),
    note: values.note.trim(),
  };
}

/** Records a payment received outside the platform; the expiry moves to the end of the paid period. */
export function RecordPaymentDialog({ tenantId, subscription, plan, open, onOpenChange }: RecordPaymentDialogProps) {
  const { t } = useTranslation();
  const { subscriptions } = useServices();
  const queryClient = useQueryClient();
  const schema = useMemo(() => paymentSchema(t), [t]);
  const form = useForm<PaymentForm>({ resolver: zodResolver(schema), values: defaults(subscription, plan) });
  const [formError, setFormError] = useState<string | null>(null);

  const record = useMutation({
    mutationFn: (values: PaymentForm) => subscriptions.recordPayment(tenantId, toInput(values)),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['subscription', tenantId] });
      void queryClient.invalidateQueries({ queryKey: TENANTS_KEY });
      onOpenChange(false);
    },
    onError: (error) =>
      setFormError(
        applyApiError(error, form.setError, {
          fields: ['amount', 'currency', 'paidAt', 'periodFrom', 'periodTo', 'note'],
        }),
      ),
  });

  const error = (name: keyof PaymentForm) => form.formState.errors[name]?.message;
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setFormError(null);
        onOpenChange(next);
      }}
      title={t('companies.payments.record')}
      description={t('companies.payments.recordDescription')}
    >
      <form
        noValidate
        className="grid gap-4"
        onSubmit={(event) => void form.handleSubmit((v) => record.mutate(v))(event)}
      >
        {formError ? <FormAlert>{formError}</FormAlert> : null}
        <div className="grid gap-4 sm:grid-cols-[1fr_120px]">
          <Field label={t('companies.payments.amount')} error={error('amount')}>
            <Input inputMode="decimal" autoComplete="off" {...form.register('amount')} />
          </Field>
          <Field label={t('companies.payments.currency')} error={error('currency')}>
            <Input autoComplete="off" maxLength={3} {...form.register('currency')} />
          </Field>
        </div>
        <Field label={t('companies.payments.paidAt')} error={error('paidAt')}>
          <Input type="date" {...form.register('paidAt')} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('companies.payments.periodFrom')} error={error('periodFrom')}>
            <Input type="date" {...form.register('periodFrom')} />
          </Field>
          <Field label={t('companies.payments.periodTo')} error={error('periodTo')}>
            <Input type="date" {...form.register('periodTo')} />
          </Field>
        </div>
        <Field label={t('companies.payments.note')} error={error('note')}>
          <Input autoComplete="off" placeholder={t('companies.payments.notePlaceholder')} {...form.register('note')} />
        </Field>
        <DialogActions>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" disabled={record.isPending}>
            {record.isPending ? t('companies.payments.recording') : t('companies.payments.record')}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
