import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import type { CreatedUser } from '@/application/ports/users.port';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { needsCompany, type PortalUser, Role } from '@/domain/user';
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

function userSchema(t: TFunction) {
  return z
    .object({
      name: z
        .string()
        .trim()
        .min(1, t('users.form.nameRequired'))
        .max(120, t('users.form.maxLength', { count: 120 })),
      email: z.string().trim().email(t('users.form.emailInvalid')),
      role: z.nativeEnum(Role),
      tenantId: z.string(),
    })
    .refine((values) => !needsCompany(values.role) || values.tenantId !== '', {
      path: ['tenantId'],
      message: t('users.form.companyRequired'),
    });
}
type UserForm = z.infer<ReturnType<typeof userSchema>>;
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
  const { t } = useTranslation();
  const { users, tenants } = useServices();
  const companies = useQuery({ queryKey: TENANTS_KEY, queryFn: () => tenants.list() });
  const schema = useMemo(() => userSchema(t), [t]);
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
          conflict: t('users.form.emailTaken'),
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
      title={user ? t('users.form.editTitle') : t('users.form.newTitle')}
      description={user ? undefined : t('users.form.newDescription')}
    >
      <form
        noValidate
        className="grid gap-4"
        onSubmit={(event) => void form.handleSubmit((v) => save.mutate(v))(event)}
      >
        {formError ? <FormAlert>{formError}</FormAlert> : null}
        <Field label={t('users.form.name')} error={error('name')}>
          <Input autoComplete="off" autoFocus {...form.register('name')} />
        </Field>
        <Field
          label={t('users.form.email')}
          error={error('email')}
          hint={user ? t('users.form.emailFixed') : undefined}
        >
          <Input type="email" autoComplete="off" disabled={user !== null} {...form.register('email')} />
        </Field>
        <Field label={t('users.form.role')} error={error('role')}>
          <SelectMenu
            disabled={isSelf}
            value={role}
            options={ROLES.map((option) => ({ value: option, label: t(`roleDescriptions.${option}`) }))}
            onChange={(option) => form.setValue('role', option, { shouldDirty: true })}
          />
        </Field>
        {needsCompany(role) ? (
          <Field label={t('users.form.company')} error={error('tenantId')}>
            <SelectMenu
              disabled={isSelf}
              value={form.watch('tenantId')}
              placeholder={companies.isPending ? t('common.loading') : t('layout.pickCompany')}
              searchPlaceholder={t('layout.searchCompany')}
              options={companies.data?.map((company) => ({ value: company.id, label: company.name })) ?? []}
              onChange={(tenantId) =>
                form.setValue('tenantId', tenantId, { shouldDirty: true, shouldValidate: form.formState.isSubmitted })
              }
            />
          </Field>
        ) : null}
        <DialogActions>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? t('common.saving') : user ? t('common.save') : t('users.form.create')}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
