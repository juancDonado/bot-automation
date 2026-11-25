import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import type { TFunction } from 'i18next';
import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { ApiError } from '@/application/errors';
import { homePath } from '@/domain/permissions';
import { Field } from '@/ui/components/field';
import { FormAlert } from '@/ui/components/form-alert';
import { Button } from '@/ui/components/ui/button';
import { Input } from '@/ui/components/ui/input';
import { apiErrorMessage } from '@/ui/lib/form-errors';
import { useServices } from '@/ui/services-context';
import { SESSION_KEY, useSession } from '@/ui/session';
import { AuthShell } from './auth-shell';

const MIN_PASSWORD_LENGTH = 12;

function changePasswordSchema(t: TFunction) {
  return z
    .object({
      currentPassword: z.string().min(1, t('auth.changePassword.currentRequired')),
      newPassword: z
        .string()
        .min(MIN_PASSWORD_LENGTH, t('auth.changePassword.minLength', { count: MIN_PASSWORD_LENGTH })),
      repeatPassword: z.string(),
    })
    .refine((values) => values.newPassword === values.repeatPassword, {
      path: ['repeatPassword'],
      message: t('auth.changePassword.mismatch'),
    });
}
type ChangePasswordForm = z.infer<ReturnType<typeof changePasswordSchema>>;

export function ChangePasswordPage() {
  const { t } = useTranslation();
  const { auth } = useServices();
  const user = useSession();
  const schema = useMemo(() => changePasswordSchema(t), [t]);
  const queryClient = useQueryClient();
  const router = useRouter();
  const form = useForm<ChangePasswordForm>({
    resolver: zodResolver(schema),
    defaultValues: { currentPassword: '', newPassword: '', repeatPassword: '' },
  });

  const change = useMutation({
    mutationFn: (values: ChangePasswordForm) => auth.changePassword(values.currentPassword, values.newPassword),
    onSuccess: (updated) => {
      queryClient.setQueryData(SESSION_KEY, updated);
      router.history.push(homePath(updated));
    },
    onError: (error) => {
      if (!(error instanceof ApiError)) return;
      if (error.status === 401) form.setError('currentPassword', { message: t('auth.changePassword.currentWrong') });
      if (error.status === 400)
        form.setError('newPassword', { message: apiErrorMessage(error, t('common.saveFailed')) });
    },
  });
  const failedWithoutField =
    change.isError && !(change.error instanceof ApiError && [400, 401].includes(change.error.status));

  return (
    <AuthShell
      title={t('auth.changePassword.title')}
      description={
        user.mustChangePassword ? t('auth.changePassword.temporary') : t('auth.changePassword.closesSessions')
      }
    >
      <form
        className="grid gap-4"
        noValidate
        onSubmit={(event) => void form.handleSubmit((v) => change.mutate(v))(event)}
      >
        {failedWithoutField ? <FormAlert>{t('common.saveFailed')}</FormAlert> : null}
        <Field label={t('auth.changePassword.current')} error={form.formState.errors.currentPassword?.message}>
          <Input type="password" autoComplete="current-password" autoFocus {...form.register('currentPassword')} />
        </Field>
        <Field
          label={t('auth.changePassword.new')}
          error={form.formState.errors.newPassword?.message}
          hint={t('auth.changePassword.minLengthHint', { count: MIN_PASSWORD_LENGTH })}
        >
          <Input type="password" autoComplete="new-password" {...form.register('newPassword')} />
        </Field>
        <Field label={t('auth.changePassword.repeat')} error={form.formState.errors.repeatPassword?.message}>
          <Input type="password" autoComplete="new-password" {...form.register('repeatPassword')} />
        </Field>
        <Button type="submit" disabled={change.isPending}>
          {change.isPending ? t('common.saving') : t('auth.changePassword.submit')}
        </Button>
      </form>
    </AuthShell>
  );
}
