import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import type { CreatedUser } from '@/application/ports/users.port';
import { needsCompany, type PortalUser, Role, ROLE_DESCRIPTION } from '@/domain/user';
import { Field } from '@/ui/components/field';
import { FormAlert } from '@/ui/components/form-alert';
import { Button } from '@/ui/components/ui/button';
import { Dialog, DialogActions } from '@/ui/components/ui/dialog';
import { Input } from '@/ui/components/ui/input';
import { SelectMenu } from '@/ui/components/ui/select-menu';
import { applyApiError } from '@/ui/lib/form-errors';
import { TENANTS_KEY } from '@/ui/query-keys';
import { useServices } from '@/ui/services-context';

/** Owners first: the usual case when onboarding a company. */
const ROLES = [Role.TENANT_OWNER, Role.TENANT_AGENT, Role.PLATFORM_ADMIN] as const;

const schema = z
  .object({
    name: z.string().trim().min(1, 'Ingresá el nombre').max(120, 'Usá hasta 120 caracteres'),
    email: z.string().trim().email('Ingresá un email válido'),
    role: z.nativeEnum(Role),
    tenantId: z.string(),
  })
  .refine((values) => !needsCompany(values.role) || values.tenantId !== '', {
    path: ['tenantId'],
    message: 'Elegí la empresa',
  });
type UserForm = z.infer<typeof schema>;
type SaveResult = { kind: 'created'; created: CreatedUser } | { kind: 'updated'; user: PortalUser };

interface UserFormDialogProps {
  /** The user to edit; null to create one. */
  user: PortalUser | null;
  /** True when editing yourself: your own role and company are not editable here. */
  isSelf: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (created: CreatedUser) => void;
  onUpdated: (user: PortalUser) => void;
}

export function UserFormDialog({ user, isSelf, open, onOpenChange, onCreated, onUpdated }: UserFormDialogProps) {
  const { users, tenants } = useServices();
  const companies = useQuery({ queryKey: TENANTS_KEY, queryFn: () => tenants.list() });
  const form = useForm<UserForm>({
    resolver: zodResolver(schema),
    values: user
      ? { name: user.name, email: user.email, role: user.role, tenantId: user.tenantId ?? '' }
      : { name: '', email: '', role: Role.TENANT_OWNER, tenantId: '' },
  });
  const [formError, setFormError] = useState<string | null>(null);
  const role = form.watch('role');

  const save = useMutation({
    mutationFn: async (values: UserForm): Promise<SaveResult> => {
      const tenantId = needsCompany(values.role) ? values.tenantId : null;
      if (user) {
        return {
          kind: 'updated',
          user: await users.update(user.id, { name: values.name, role: values.role, tenantId }),
        };
      }
      const input = { name: values.name, email: values.email, role: values.role, tenantId };
      return { kind: 'created', created: await users.create(input) };
    },
    onSuccess: (result) => {
      if (result.kind === 'created') onCreated(result.created);
      else onUpdated(result.user);
      onOpenChange(false);
    },
    onError: (error) =>
      setFormError(
        applyApiError(error, form.setError, {
          fields: ['name', 'email', 'role', 'tenantId'],
          conflict: 'Ya existe un usuario con ese email',
        }),
      ),
  });

  const error = (name: keyof UserForm) => form.formState.errors[name]?.message;
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setFormError(null);
        if (!next) form.reset();
        onOpenChange(next);
      }}
      title={user ? 'Editar usuario' : 'Nuevo usuario'}
      description={user ? undefined : 'Le vamos a generar una contraseña temporal para el primer ingreso.'}
    >
      <form
        noValidate
        className="grid gap-4"
        onSubmit={(event) => void form.handleSubmit((v) => save.mutate(v))(event)}
      >
        {formError ? <FormAlert>{formError}</FormAlert> : null}
        <Field label="Nombre" error={error('name')}>
          <Input autoComplete="off" autoFocus {...form.register('name')} />
        </Field>
        <Field label="Email" error={error('email')} hint={user ? 'El email no se puede cambiar.' : undefined}>
          <Input type="email" autoComplete="off" disabled={user !== null} {...form.register('email')} />
        </Field>
        <Field label="Rol" error={error('role')}>
          <SelectMenu
            disabled={isSelf}
            value={role}
            options={ROLES.map((option) => ({ value: option, label: ROLE_DESCRIPTION[option] }))}
            onChange={(option) => form.setValue('role', option, { shouldDirty: true })}
          />
        </Field>
        {needsCompany(role) ? (
          <Field label="Empresa" error={error('tenantId')}>
            <SelectMenu
              disabled={isSelf}
              value={form.watch('tenantId')}
              placeholder={companies.isPending ? 'Cargando…' : 'Elegí una empresa'}
              searchPlaceholder="Buscar empresa…"
              options={companies.data?.map((company) => ({ value: company.id, label: company.name })) ?? []}
              onChange={(tenantId) =>
                form.setValue('tenantId', tenantId, { shouldDirty: true, shouldValidate: form.formState.isSubmitted })
              }
            />
          </Field>
        ) : null}
        <DialogActions>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? 'Guardando…' : user ? 'Guardar' : 'Crear usuario'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
