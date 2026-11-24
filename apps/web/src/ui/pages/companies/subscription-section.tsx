import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import type { SubscriptionOverview } from '@/application/ports/subscriptions.port';
import { formatUtcDay, fromIsoDay, toIsoDay } from '@/domain/dates';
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
import { TENANTS_KEY } from '@/ui/query-keys';
import { useServices } from '@/ui/services-context';
import { PaymentsTable } from './payments-table';
import { RecordPaymentDialog } from './record-payment-dialog';

const day = z.string().refine((value) => fromIsoDay(value) !== null, 'Elegí una fecha');
const schema = z
  .object({
    planId: z.string().min(1, 'Elegí un plan'),
    startsAt: day,
    expiresAt: day,
    notes: z.string().max(2000, 'Usá hasta 2000 caracteres'),
  })
  .refine((values) => values.expiresAt > values.startsAt, {
    path: ['expiresAt'],
    message: 'Tiene que ser posterior al inicio',
  });
type SubscriptionForm = z.infer<typeof schema>;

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
  const titleId = useId();
  const { subscriptions, plans } = useServices();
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
            Suscripción
          </h2>
          {details ? <Button onClick={() => setPaying(true)}>Registrar pago</Button> : null}
        </header>
        {overview.isPending ? (
          <LoadingState label="Cargando suscripción…" />
        ) : overview.isError ? (
          <ErrorState message="No pudimos cargar la suscripción" onRetry={() => void overview.refetch()} />
        ) : (
          <>
            {details?.summary ? (
              <dl className="grid gap-3 text-sm sm:grid-cols-3">
                <div>
                  <dt className="text-xs text-muted-foreground">Estado</dt>
                  <dd className="mt-1">
                    <SubscriptionBadge status={details.summary.status} />
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Vence</dt>
                  <dd className="mt-1 tabular-nums">{formatUtcDay(details.summary.expiresAt)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Se suspende si no paga</dt>
                  <dd className="mt-1 tabular-nums">{formatUtcDay(details.summary.suspendsAt)}</dd>
                </div>
              </dl>
            ) : (
              <p className="text-sm text-muted-foreground">Esta empresa no tiene suscripción: no vence nunca.</p>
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
                <Field label="Plan" error={error('planId')}>
                  <SelectMenu
                    value={form.watch('planId')}
                    placeholder={planList.isPending ? 'Cargando…' : 'Elegí un plan'}
                    options={selectablePlans.map((plan) => ({ value: plan.id, label: plan.name }))}
                    onChange={(planId) =>
                      form.setValue('planId', planId, { shouldDirty: true, shouldValidate: form.formState.isSubmitted })
                    }
                  />
                </Field>
                <Field label="Desde" error={error('startsAt')}>
                  <Input type="date" {...form.register('startsAt')} />
                </Field>
                <Field label="Vence" error={error('expiresAt')}>
                  <Input type="date" {...form.register('expiresAt')} />
                </Field>
              </div>
              <Field label="Notas" error={error('notes')}>
                <Input autoComplete="off" {...form.register('notes')} />
              </Field>
              <div>
                <Button type="submit" variant="outline" disabled={save.isPending}>
                  {save.isPending ? 'Guardando…' : 'Guardar suscripción'}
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
