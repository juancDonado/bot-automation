import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter, useSearch } from '@tanstack/react-router';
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
import { useServices } from '@/ui/services-context';
import { safeRedirect, SESSION_KEY } from '@/ui/session';
import { AuthShell } from './auth-shell';

function loginSchema(t: TFunction) {
  return z.object({
    email: z.string().trim().min(1, t('auth.login.emailRequired')),
    password: z.string().min(1, t('auth.login.passwordRequired')),
  });
}
type LoginForm = z.infer<ReturnType<typeof loginSchema>>;

function loginErrorMessage(error: unknown, t: TFunction): string {
  if (error instanceof ApiError && error.status === 401) return t('auth.login.wrongCredentials');
  if (error instanceof ApiError && error.status === 429) return t('auth.login.tooManyAttempts');
  return t('auth.login.failed');
}

export function LoginPage() {
  const { t } = useTranslation();
  const { auth } = useServices();
  const queryClient = useQueryClient();
  const router = useRouter();
  const search = useSearch({ from: '/login' });
  const schema = useMemo(() => loginSchema(t), [t]);
  const form = useForm<LoginForm>({ resolver: zodResolver(schema), defaultValues: { email: '', password: '' } });

  const login = useMutation({
    mutationFn: (values: LoginForm) => auth.login(values.email, values.password),
    onSuccess: (user) => {
      // Nothing loaded for a previous user may survive a new sign-in.
      queryClient.clear();
      queryClient.setQueryData(SESSION_KEY, user);
      router.history.push(safeRedirect(search.redirect) ?? homePath(user));
    },
  });

  return (
    <AuthShell title={t('auth.login.title')} description={t('auth.login.description')}>
      <form
        className="grid gap-4"
        noValidate
        onSubmit={(event) => void form.handleSubmit((v) => login.mutate(v))(event)}
      >
        {login.isError ? (
          <FormAlert>{loginErrorMessage(login.error, t)}</FormAlert>
        ) : search.expired ? (
          <FormAlert tone="info">{t('auth.login.sessionEnded')}</FormAlert>
        ) : null}
        <Field label={t('auth.login.email')} error={form.formState.errors.email?.message}>
          <Input type="email" autoComplete="username" autoFocus {...form.register('email')} />
        </Field>
        <Field label={t('auth.login.password')} error={form.formState.errors.password?.message}>
          <Input type="password" autoComplete="current-password" {...form.register('password')} />
        </Field>
        <Button type="submit" disabled={login.isPending}>
          {login.isPending ? t('auth.login.submitting') : t('auth.login.submit')}
        </Button>
      </form>
    </AuthShell>
  );
}
