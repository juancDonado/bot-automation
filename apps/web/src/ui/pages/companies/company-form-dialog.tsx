import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { type z } from 'zod';
import { Field } from '@/ui/components/field';
import { FormAlert } from '@/ui/components/form-alert';
import { Button } from '@/ui/components/ui/button';
import { Dialog, DialogActions } from '@/ui/components/ui/dialog';
import { Input } from '@/ui/components/ui/input';
import { applyApiError } from '@/ui/lib/form-errors';
import { TENANTS_KEY } from '@/ui/query-keys';
import { useServices } from '@/ui/services-context';

import { useTranslation } from 'react-i18next';

import { companyNameSchema } from './company-name-schema';

type CompanyForm = z.infer<ReturnType<typeof companyNameSchema>>;

/** Creates a company and opens it, to give it a subscription, channels and users next. */
export function CompanyFormDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useTranslation();
  const { tenants } = useServices();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const schema = useMemo(() => companyNameSchema(t), [t]);
  const form = useForm<CompanyForm>({ resolver: zodResolver(schema), defaultValues: { name: '' } });
  const [formError, setFormError] = useState<string | null>(null);

  const create = useMutation({
    mutationFn: (values: CompanyForm) => tenants.create(values.name),
    onSuccess: (company) => {
      void queryClient.invalidateQueries({ queryKey: TENANTS_KEY });
      queryClient.setQueryData(['tenant', company.id], company);
      onOpenChange(false);
      void navigate({ to: '/companies/$tenantId', params: { tenantId: company.id } });
    },
    onError: (error) => setFormError(applyApiError(error, form.setError, { fields: ['name'] })),
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) form.reset();
        setFormError(null);
        onOpenChange(next);
      }}
      title={t('companies.form.newTitle')}
      description={t('companies.form.newDescription')}
    >
      <form
        noValidate
        className="grid gap-4"
        onSubmit={(event) => void form.handleSubmit((v) => create.mutate(v))(event)}
      >
        {formError ? <FormAlert>{formError}</FormAlert> : null}
        <Field label={t('companies.form.name')} error={form.formState.errors.name?.message}>
          <Input autoFocus autoComplete="off" {...form.register('name')} />
        </Field>
        <DialogActions>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" disabled={create.isPending}>
            {create.isPending ? t('companies.form.creating') : t('companies.form.create')}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
