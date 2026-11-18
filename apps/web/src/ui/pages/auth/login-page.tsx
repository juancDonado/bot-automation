import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter, useSearch } from '@tanstack/react-router';
import { useForm } from 'react-hook-form';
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

const schema = z.object({
  email: z.string().trim().min(1, 'Ingresá tu email'),
  password: z.string().min(1, 'Ingresá tu contraseña'),
});
type LoginForm = z.infer<typeof schema>;

function loginErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 401) return 'Email o contraseña incorrectos';
  if (error instanceof ApiError && error.status === 429) return 'Demasiados intentos, esperá unos minutos';
  return 'No se pudo ingresar, probá de nuevo';
}

export function LoginPage() {
  const { auth } = useServices();
  const queryClient = useQueryClient();
  const router = useRouter();
  const search = useSearch({ from: '/login' });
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
    <AuthShell title="Ingresá a Bot Portal" description="Usá el email y la contraseña que te dio el administrador.">
      <form
        className="grid gap-4"
        noValidate
        onSubmit={(event) => void form.handleSubmit((v) => login.mutate(v))(event)}
      >
        {login.isError ? (
          <FormAlert>{loginErrorMessage(login.error)}</FormAlert>
        ) : search.expired ? (
          <FormAlert tone="info">Tu sesión terminó, ingresá de nuevo</FormAlert>
        ) : null}
        <Field label="Email" error={form.formState.errors.email?.message}>
          <Input type="email" autoComplete="username" autoFocus {...form.register('email')} />
        </Field>
        <Field label="Contraseña" error={form.formState.errors.password?.message}>
          <Input type="password" autoComplete="current-password" {...form.register('password')} />
        </Field>
        <Button type="submit" disabled={login.isPending}>
          {login.isPending ? 'Ingresando…' : 'Ingresar'}
        </Button>
      </form>
    </AuthShell>
  );
}
