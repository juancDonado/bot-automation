import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { TFunction } from 'i18next';
import { useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import type { SubscriptionOverview } from '@/application/ports/subscriptions.port';
import { fromIsoDay, toIsoDay } from '@/domain/dates';
import type { SubscriptionDetails } from '@/domain/subscription';
import { Field } from '@/ui/components/field';
import { FormAlert } from '@/ui/components/form-alert';
import { ErrorState, LoadingState } from '@/ui/components/query-states';
import { SubscriptionBadge } from '@/ui/components/subscription-badge';
import { Button } from '@/ui/components/ui/button';
import { Card } from '@/ui/components/ui/card';
import { SelectMenu } from '@/ui/components/ui/select-menu';
import { Input } from '@/ui/components/ui/input';
import { applyApiError } from '@/ui/lib/form-errors';
import { formatUtcDay } from '@/ui/lib/format';
import { TENANTS_KEY } from '@/ui/query-keys';
import { useServices } from '@/ui/services-context';
import { PaymentsTable } from './payments-table';
import { RecordPaymentDialog } from './record-payment-dialog';

function subscriptionSchema(t: TFunction) {
  const day = z.string().refine((value) => fromIsoDay(value) !== null, t('companies.form.dateRequired'));
  return z
    .object({
      planId: z.string().min(1, t('companies.subscription.planRequired')),
      startsAt: day,
      expiresAt: day,
      notes: z.string().max(2000, t('users.form.maxLength', { count: 2000 })),
    })
    .refine((values) => values.expiresAt > values.startsAt, {
      path: ['expiresAt'],
      message: t('companies.subscription.afterStart'),
    });
}
type SubscriptionForm = z.infer<ReturnType<typeof subscriptionSchema>>;

function formValues(details: SubscriptionDetails | null): SubscriptionForm {
  return details
    ? {
        planId: details.planId,
        startsAt: toIsoDay(details.startsAt),
        expiresAt: toIsoDay(details.expiresAt),
        notes: details.notes,
      }
    : { planId: '', startsAt: '', expiresAt: '', notes: '' };
}

/** A company's manual subscription: plan, dates, state, payments. Platform admin only. */
export function SubscriptionSection({ tenantId }: { tenantId: string }) {
  const { t } = useTranslation();
  const titleId = useId();
  const { subscriptions, plans } = useServices();
  const schema = useMemo(() => subscriptionSchema(t), [t]);
  const queryClient = useQueryClient();
  const key = ['subscription', tenantId] as const;
  const overview = useQuery({ queryKey: key, queryFn: () => subscriptions.overview(tenantId) });
  const planList = useQuery({ queryKey: ['plans'], queryFn: () => plans.list() });
  const details = overview.data?.subscription ?? null;
  const form = useForm<SubscriptionForm>({ resolver: zodResolver(schema), values: formValues(details) });
  const [formError, setFormError] = useState<string | null>(null);
  const [paying, setPaying] = useState(false);

  const save = useMutation({
    mutationFn: (values: SubscriptionForm) =>
      subscriptions.set(tenantId, {
        planId: values.planId,
        startsAt: fromIsoDay(values.startsAt) ?? new Date(NaN),
        expiresAt: fromIsoDay(values.expiresAt) ?? new Date(NaN),
        notes: values.notes.trim(),
      }),
    onSuccess: (saved) => {
      queryClient.setQueryData<SubscriptionOverview>(key, (current) => ({
        subscription: saved,
        payments: current?.payments ?? [],
      }));
      void queryClient.invalidateQueries({ queryKey: TENANTS_KEY });
    },
    onError: (error) =>
      setFormError(applyApiError(error, form.setError, { fields: ['planId', 'startsAt', 'expiresAt', 'notes'] })),
  });

  // Inactive plans stay selectable only if the company already has them.
  const selectablePlans = planList.data?.filter((plan) => plan.isActive || plan.id === details?.planId) ?? [];
  const currentPlan = planList.data?.find((plan) => plan.id === details?.planId) ?? null;
  const error = (name: keyof SubscriptionForm) => form.formState.errors[name]?.message;

  return (
    <>
      <Card role="region" aria-labelledby={titleId} className="grid gap-5 p-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <h2 id={titleId} className="text-base font-semibold">
            {t('companies.subscription.title')}
          </h2>
          {details ? <Button onClick={() => setPaying(true)}>{t('companies.payments.record')}</Button> : null}
        </header>
        {overview.isPending ? (
          <LoadingState label={t('companies.subscription.loading')} />
        ) : overview.isError ? (
          <ErrorState message={t('companies.subscription.failed')} onRetry={() => void overview.refetch()} />
        ) : (
          <>
            {details?.summary ? (
              <dl className="grid gap-3 text-sm sm:grid-cols-3">
                <div>
                  <dt className="text-xs text-muted-foreground">{t('companies.colStatus')}</dt>
                  <dd className="mt-1">
                    <SubscriptionBadge status={details.summary.status} />
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">{t('companies.subscription.expires')}</dt>
                  <dd className="mt-1 tabular-nums">{formatUtcDay(details.summary.expiresAt)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">{t('companies.subscription.suspends')}</dt>
                  <dd className="mt-1 tabular-nums">{formatUtcDay(details.summary.suspendsAt)}</dd>
                </div>
              </dl>
            ) : (
              <p className="text-sm text-muted-foreground">{t('companies.subscription.none')}</p>
            )}
            <form
              noValidate
              className="grid gap-4"
              onSubmit={(event) =>
                void form.handleSubmit((values) => {
                  setFormError(null);
                  save.mutate(values);
                })(event)
              }
            >
              {formError ? <FormAlert>{formError}</FormAlert> : null}
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label={t('companies.subscription.plan')} error={error('planId')}>
                  <SelectMenu
                    value={form.watch('planId')}
                    placeholder={planList.isPending ? t('common.loading') : t('companies.subscription.planRequired')}
                    options={selectablePlans.map((plan) => ({ value: plan.id, label: plan.name }))}
                    onChange={(planId) =>
                      form.setValue('planId', planId, { shouldDirty: true, shouldValidate: form.formState.isSubmitted })
                    }
                  />
                </Field>
                <Field label={t('companies.subscription.from')} error={error('startsAt')}>
                  <Input type="date" {...form.register('startsAt')} />
                </Field>
                <Field label={t('companies.subscription.expires')} error={error('expiresAt')}>
                  <Input type="date" {...form.register('expiresAt')} />
                </Field>
              </div>
              <Field label={t('companies.subscription.notes')} error={error('notes')}>
                <Input autoComplete="off" {...form.register('notes')} />
              </Field>
              <div>
                <Button type="submit" variant="outline" disabled={save.isPending}>
                  {save.isPending ? t('common.saving') : t('companies.subscription.save')}
                </Button>
              </div>
            </form>
          </>
        )}
      </Card>
      {overview.data?.subscription ? (
        <>
          <PaymentsTable payments={overview.data.payments} />
          <RecordPaymentDialog
            tenantId={tenantId}
            subscription={overview.data.subscription}
            plan={currentPlan}
            open={paying}
            onOpenChange={setPaying}
          />
        </>
      ) : null}
    </>
  );
}
