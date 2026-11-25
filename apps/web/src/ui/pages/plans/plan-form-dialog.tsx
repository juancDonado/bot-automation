import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { TFunction } from 'i18next';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { isMoney } from '@/domain/money';
import type { Plan, PlanInput } from '@/domain/plan';
import { Field } from '@/ui/components/field';
import { FormAlert } from '@/ui/components/form-alert';
import { Button } from '@/ui/components/ui/button';
import { Dialog, DialogActions } from '@/ui/components/ui/dialog';
import { Input } from '@/ui/components/ui/input';
import { applyApiError } from '@/ui/lib/form-errors';
import { useServices } from '@/ui/services-context';

function planSchema(t: TFunction) {
  return z.object({
    name: z
      .string()
      .trim()
      .min(1, t('plans.nameRequired'))
      .max(80, t('users.form.maxLength', { count: 80 })),
    monthlyPrice: z.string().trim().refine(isMoney, t('companies.payments.amountInvalid')),
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/, t('companies.payments.currencyInvalid')),
    description: z
      .string()
      .trim()
      .max(1000, t('users.form.maxLength', { count: 1000 })),
    isActive: z.boolean(),
  });
}
type PlanForm = z.infer<ReturnType<typeof planSchema>>;

const EMPTY: PlanForm = { name: '', monthlyPrice: '', currency: 'USD', description: '', isActive: true };

interface PlanFormDialogProps {
  /** The plan to edit; null to create one. */
  plan: Plan | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function PlanFormDialog({ plan, open, onOpenChange }: PlanFormDialogProps) {
  const { t } = useTranslation();
  const { plans } = useServices();
  const queryClient = useQueryClient();
  const schema = useMemo(() => planSchema(t), [t]);
  const form = useForm<PlanForm>({ resolver: zodResolver(schema), values: plan ?? EMPTY });
  const [formError, setFormError] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: (input: PlanInput) => (plan ? plans.update(plan.id, input) : plans.create(input)),
    onSuccess: (saved) => {
      // The list is updated in place: no extra request, and the new plan shows at once.
      queryClient.setQueryData<Plan[]>(['plans'], (current = []) =>
        plan ? current.map((item) => (item.id === saved.id ? saved : item)) : [...current, saved],
      );
      onOpenChange(false);
    },
    onError: (error) =>
      setFormError(
        applyApiError(error, form.setError, {
          fields: ['name', 'monthlyPrice', 'currency', 'description'],
          conflict: t('plans.nameTaken'),
        }),
      ),
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setFormError(null);
        if (!next) form.reset();
        onOpenChange(next);
      }}
      title={plan ? t('plans.editTitle') : t('plans.newTitle')}
      description={t('plans.formDescription')}
    >
      <form
        noValidate
        className="grid gap-4"
        onSubmit={(event) => void form.handleSubmit((v) => save.mutate(v))(event)}
      >
        {formError ? <FormAlert>{formError}</FormAlert> : null}
        <Field label={t('plans.name')} error={form.formState.errors.name?.message}>
          <Input autoComplete="off" autoFocus {...form.register('name')} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-[1fr_120px]">
          <Field label={t('plans.monthlyPrice')} error={form.formState.errors.monthlyPrice?.message}>
            <Input inputMode="decimal" autoComplete="off" {...form.register('monthlyPrice')} />
          </Field>
          <Field label={t('companies.payments.currency')} error={form.formState.errors.currency?.message}>
            <Input autoComplete="off" maxLength={3} {...form.register('currency')} />
          </Field>
        </div>
        <Field label={t('plans.planDescription')} error={form.formState.errors.description?.message}>
          <Input autoComplete="off" {...form.register('description')} />
        </Field>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="h-4 w-4 accent-[rgb(var(--primary))]" {...form.register('isActive')} />
          {t('plans.activeHint')}
        </label>
        <DialogActions>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? t('common.saving') : plan ? t('common.save') : t('plans.create')}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
