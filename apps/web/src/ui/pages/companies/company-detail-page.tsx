import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import { useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useForm } from 'react-hook-form';
import { type z } from 'zod';
import { ApiError } from '@/application/errors';
import type { TenantPatch, TenantView } from '@/domain/tenant';
import { ConfirmByTypingDialog } from '@/ui/components/confirm-by-typing-dialog';
import { Field } from '@/ui/components/field';
import { FormAlert } from '@/ui/components/form-alert';
import { PageHeader } from '@/ui/components/page-header';
import { EmptyState, ErrorState, LoadingState } from '@/ui/components/query-states';
import { ActiveBadge } from '@/ui/components/subscription-badge';
import { Button } from '@/ui/components/ui/button';
import { Card } from '@/ui/components/ui/card';
import { Input } from '@/ui/components/ui/input';
import { applyApiError, genericSaveError } from '@/ui/lib/form-errors';
import { TENANTS_KEY } from '@/ui/query-keys';
import { useServices } from '@/ui/services-context';
import { useTenantId } from '@/ui/tenant';
import { companyNameSchema } from './company-name-schema';
import { SubscriptionSection } from './subscription-section';

type NameForm = z.infer<ReturnType<typeof companyNameSchema>>;

function CompanyData({ company, onSave }: { company: TenantView; onSave: (patch: TenantPatch) => Promise<unknown> }) {
  const { t } = useTranslation();
  const titleId = useId();
  const schema = useMemo(() => companyNameSchema(t), [t]);
  const form = useForm<NameForm>({ resolver: zodResolver(schema), values: { name: company.name } });
  const [formError, setFormError] = useState<string | null>(null);

  const submit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      await onSave({ name: values.name });
    } catch (error) {
      setFormError(applyApiError(error, form.setError, { fields: ['name'] }));
    }
  });

  return (
    <Card role="region" aria-labelledby={titleId} className="p-6">
      <h2 id={titleId} className="mb-4 text-base font-semibold">
        {t('companies.detail.data')}
      </h2>
      <form
        noValidate
        className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end"
        onSubmit={(event) => void submit(event)}
      >
        {formError ? (
          <div className="sm:col-span-2">
            <FormAlert>{formError}</FormAlert>
          </div>
        ) : null}
        <Field label={t('companies.form.name')} error={form.formState.errors.name?.message}>
          <Input autoComplete="off" {...form.register('name')} />
        </Field>
        <Button type="submit" variant="outline" disabled={form.formState.isSubmitting}>
          {t('common.save')}
        </Button>
      </form>
    </Card>
  );
}

export function CompanyDetailPage() {
  const { t } = useTranslation();
  const tenantId = useTenantId();
  const { tenants } = useServices();
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ['tenant', tenantId], queryFn: () => tenants.get(tenantId) });
  const [confirming, setConfirming] = useState(false);

  const update = useMutation({
    mutationFn: (patch: TenantPatch) => tenants.update(tenantId, patch),
    onSuccess: (company) => {
      queryClient.setQueryData(['tenant', tenantId], company);
      void queryClient.invalidateQueries({ queryKey: TENANTS_KEY });
    },
  });

  const back = (
    <Link to="/companies" className="mb-3 inline-flex items-center gap-1.5 text-xs text-info hover:underline">
      <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
      {t('companies.title')}
    </Link>
  );

  if (query.isPending) return <LoadingState label={t('companies.detail.loading')} />;
  if (query.isError) {
    return (
      <>
        {back}
        {query.error instanceof ApiError && query.error.status === 404 ? (
          <EmptyState message={t('companies.detail.notFound')} />
        ) : (
          <ErrorState message={t('companies.detail.failed')} onRetry={() => void query.refetch()} />
        )}
      </>
    );
  }

  const company = query.data;
  return (
    <>
      {back}
      <PageHeader
        title={company.name}
        actions={
          <>
            <ActiveBadge isActive={company.isActive} />
            {company.isActive ? (
              <Button variant="danger" onClick={() => setConfirming(true)}>
                {t('companies.detail.deactivate')}
              </Button>
            ) : (
              <Button disabled={update.isPending} onClick={() => update.mutate({ isActive: true })}>
                {t('companies.detail.reactivate')}
              </Button>
            )}
          </>
        }
      />
      {update.isError && !confirming ? (
        <div className="mb-4">
          <FormAlert>{genericSaveError()}</FormAlert>
        </div>
      ) : null}
      <div className="grid gap-4">
        <CompanyData company={company} onSave={(patch) => update.mutateAsync(patch)} />
        <SubscriptionSection tenantId={tenantId} />
      </div>
      <ConfirmByTypingDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={t('companies.detail.deactivateTitle', { name: company.name })}
        description={t('companies.detail.deactivateDescription', { name: company.name })}
        expected={company.name}
        confirmLabel={t('users.deactivate')}
        pending={update.isPending}
        error={update.isError ? genericSaveError() : null}
        onConfirm={() => update.mutate({ isActive: false }, { onSuccess: () => setConfirming(false) })}
      />
    </>
  );
}
