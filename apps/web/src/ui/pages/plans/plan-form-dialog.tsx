import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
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

const schema = z.object({
  name: z.string().trim().min(1, 'Ingresá el nombre del plan').max(80, 'Usá hasta 80 caracteres'),
  monthlyPrice: z.string().trim().refine(isMoney, 'Ingresá un monto como 49.90'),
  currency: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}$/, 'Usá un código de 3 letras, como USD'),
  description: z.string().trim().max(1000, 'Usá hasta 1000 caracteres'),
  isActive: z.boolean(),
});
type PlanForm = z.infer<typeof schema>;

const EMPTY: PlanForm = { name: '', monthlyPrice: '', currency: 'USD', description: '', isActive: true };

interface PlanFormDialogProps {
  /** The plan to edit; null to create one. */
  plan: Plan | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function PlanFormDialog({ plan, open, onOpenChange }: PlanFormDialogProps) {
  const { plans } = useServices();
  const queryClient = useQueryClient();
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
          conflict: 'Ya existe un plan con ese nombre',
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
      title={plan ? 'Editar plan' : 'Nuevo plan'}
      description="El precio es informativo: el cobro se hace por fuera de la plataforma."
    >
      <form
        noValidate
        className="grid gap-4"
        onSubmit={(event) => void form.handleSubmit((v) => save.mutate(v))(event)}
      >
        {formError ? <FormAlert>{formError}</FormAlert> : null}
        <Field label="Nombre" error={form.formState.errors.name?.message}>
          <Input autoComplete="off" autoFocus {...form.register('name')} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-[1fr_120px]">
          <Field label="Precio mensual" error={form.formState.errors.monthlyPrice?.message}>
            <Input inputMode="decimal" autoComplete="off" {...form.register('monthlyPrice')} />
          </Field>
          <Field label="Moneda" error={form.formState.errors.currency?.message}>
            <Input autoComplete="off" maxLength={3} {...form.register('currency')} />
          </Field>
        </div>
        <Field label="Descripción" error={form.formState.errors.description?.message}>
          <Input autoComplete="off" {...form.register('description')} />
        </Field>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="h-4 w-4 accent-[rgb(var(--primary))]" {...form.register('isActive')} />
          Activo (se puede asignar a empresas)
        </label>
        <DialogActions>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? 'Guardando…' : plan ? 'Guardar' : 'Crear plan'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
