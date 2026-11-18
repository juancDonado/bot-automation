import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { ApiError } from '@/application/errors';
import { homePath } from '@/domain/permissions';
import { Field } from '@/ui/components/field';
import { FormAlert } from '@/ui/components/form-alert';
import { Button } from '@/ui/components/ui/button';
import { Input } from '@/ui/components/ui/input';
import { useServices } from '@/ui/services-context';
import { SESSION_KEY, useSession } from '@/ui/session';
import { AuthShell } from './auth-shell';

const MIN_PASSWORD_LENGTH = 12;

const schema = z
  .object({
    currentPassword: z.string().min(1, 'Ingresá tu contraseña actual'),
    newPassword: z.string().min(MIN_PASSWORD_LENGTH, `Usá al menos ${MIN_PASSWORD_LENGTH} caracteres`),
    repeatPassword: z.string(),
  })
  .refine((values) => values.newPassword === values.repeatPassword, {
    path: ['repeatPassword'],
    message: 'Las contraseñas no coinciden',
  });
type ChangePasswordForm = z.infer<typeof schema>;

export function ChangePasswordPage() {
  const { auth } = useServices();
  const user = useSession();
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
      if (error.status === 401) form.setError('currentPassword', { message: 'La contraseña actual no es correcta' });
      if (error.status === 400) form.setError('newPassword', { message: error.message });
    },
  });
  const failedWithoutField =
    change.isError && !(change.error instanceof ApiError && [400, 401].includes(change.error.status));

  return (
    <AuthShell
      title="Elegí tu contraseña"
      description={
        user.mustChangePassword
          ? 'Estás usando una contraseña temporal. Cambiala para entrar al portal.'
          : 'Al cambiarla se cierran tus otras sesiones.'
      }
    >
      <form
        className="grid gap-4"
        noValidate
        onSubmit={(event) => void form.handleSubmit((v) => change.mutate(v))(event)}
      >
        {failedWithoutField ? <FormAlert>No se pudo guardar, probá de nuevo</FormAlert> : null}
        <Field label="Contraseña actual" error={form.formState.errors.currentPassword?.message}>
          <Input type="password" autoComplete="current-password" autoFocus {...form.register('currentPassword')} />
        </Field>
        <Field
          label="Contraseña nueva"
          error={form.formState.errors.newPassword?.message}
          hint={`Al menos ${MIN_PASSWORD_LENGTH} caracteres.`}
        >
          <Input type="password" autoComplete="new-password" {...form.register('newPassword')} />
        </Field>
        <Field label="Repetí la contraseña nueva" error={form.formState.errors.repeatPassword?.message}>
          <Input type="password" autoComplete="new-password" {...form.register('repeatPassword')} />
        </Field>
        <Button type="submit" disabled={change.isPending}>
          {change.isPending ? 'Guardando…' : 'Guardar contraseña'}
        </Button>
      </form>
    </AuthShell>
  );
}
