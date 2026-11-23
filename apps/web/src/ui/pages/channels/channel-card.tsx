import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Lock } from 'lucide-react';
import { useId, useState } from 'react';
import { useForm } from 'react-hook-form';
import {
  buildChannelSave,
  CHANNEL_FIELDS,
  CHANNEL_LABEL,
  channelState,
  type ChannelSaveInput,
  type ChannelState,
  type ChannelView,
} from '@/domain/channel';
import { Field } from '@/ui/components/field';
import { FormAlert } from '@/ui/components/form-alert';
import { SecretField } from '@/ui/components/secret-field';
import { Badge, type BadgeTone } from '@/ui/components/ui/badge';
import { Button } from '@/ui/components/ui/button';
import { Card } from '@/ui/components/ui/card';
import { Input } from '@/ui/components/ui/input';
import { Switch } from '@/ui/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/ui/components/ui/tabs';
import { applyApiError } from '@/ui/lib/form-errors';
import { useServices } from '@/ui/services-context';
import { ChannelIcon } from './channel-icon';
import { WebhookSetup } from './webhook-setup';

const STATE: Readonly<Record<ChannelState, { label: string; tone: BadgeTone }>> = {
  connected: { label: 'Conectado', tone: 'ok' },
  inactive: { label: 'Desactivado', tone: 'warn' },
  unconfigured: { label: 'Sin configurar', tone: 'neutral' },
};

type FormValues = Record<string, string>;

/** Public fields prefilled; secrets always start empty (they are write-only). */
function initialValues(view: ChannelView): FormValues {
  const fields = CHANNEL_FIELDS[view.channel];
  return {
    ...Object.fromEntries(fields.public.map((field) => [field.key, view.publicFields[field.key] ?? ''])),
    ...Object.fromEntries(fields.secret.map((field) => [field.key, ''])),
  };
}

export function ChannelCard({ tenantId, view }: { tenantId: string; view: ChannelView }) {
  const titleId = useId();
  const formId = useId();
  const { channels } = useServices();
  const queryClient = useQueryClient();
  const fields = CHANNEL_FIELDS[view.channel];
  const state = STATE[channelState(view)];
  const form = useForm<FormValues>({ defaultValues: initialValues(view) });
  const [formError, setFormError] = useState<string | null>(null);
  // Results and errors show in the credentials: acting from the webhook tab brings it back.
  const [section, setSection] = useState<'credentials' | 'webhook'>('credentials');
  const showCredentials = () => setSection('credentials');

  const store = (updated: ChannelView) =>
    queryClient.setQueryData<ChannelView[]>(['channels', tenantId], (current) =>
      current?.map((item) => (item.channel === updated.channel ? updated : item)),
    );

  const save = useMutation({
    mutationFn: (input: ChannelSaveInput) => channels.save(tenantId, view.channel, input),
    onSuccess: (updated) => {
      store(updated);
      // Whatever secret was typed leaves the screen: only its new mask comes back.
      form.reset(initialValues(updated));
      test.reset();
    },
    onError: (error) => {
      showCredentials();
      setFormError(applyApiError(error, form.setError));
    },
  });
  const toggle = useMutation({
    mutationFn: (isActive: boolean) => channels.setActive(tenantId, view.channel, isActive),
    onSuccess: store,
  });
  const test = useMutation({ mutationFn: () => channels.test(tenantId, view.channel), onSettled: showCredentials });

  const submit = form.handleSubmit((values) => {
    setFormError(null);
    const result = buildChannelSave(view, values);
    if (!result.ok) {
      showCredentials();
      for (const key of result.missing) form.setError(key, { message: 'Completá este campo' });
      return;
    }
    save.mutate(result.input);
  }, showCredentials);

  const credentials = (
    <form id={formId} className="grid gap-3" noValidate onSubmit={(event) => void submit(event)}>
      {formError ? <FormAlert>{formError}</FormAlert> : null}
      {toggle.isError ? <FormAlert>No se pudo cambiar el estado del canal, probá de nuevo</FormAlert> : null}
      {fields.public.map((field) => (
        <Field key={field.key} label={field.label} error={form.formState.errors[field.key]?.message}>
          <Input autoComplete="off" {...form.register(field.key)} />
        </Field>
      ))}
      {fields.secret.map((field) => (
        <SecretField
          key={field.key}
          label={field.label}
          masked={view.maskedSecrets[field.key]}
          error={form.formState.errors[field.key]?.message}
          hintInPlaceholder
          {...form.register(field.key)}
        />
      ))}
      {test.isError ? <FormAlert>No se pudo probar la conexión, probá de nuevo</FormAlert> : null}
      {test.data ? (
        test.data.ok ? (
          <FormAlert tone="info">Conexión correcta</FormAlert>
        ) : (
          <FormAlert>Meta respondió: {test.data.reason}</FormAlert>
        )
      ) : null}
    </form>
  );

  return (
    <Card role="region" aria-labelledby={titleId} className="flex min-h-0 min-w-0 flex-col">
      <header className="grid gap-3 border-b p-5">
        <div className="flex items-center gap-2">
          <ChannelIcon channel={view.channel} />
          <h2 id={titleId} className="text-base font-semibold">
            {CHANNEL_LABEL[view.channel]}
          </h2>
          <Badge tone={state.tone} className="ml-auto">
            {state.label}
          </Badge>
        </div>
        {view.isConfigured ? (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Switch
              label="Canal activo"
              checked={view.isActive}
              disabled={toggle.isPending}
              onCheckedChange={(checked) => toggle.mutate(checked)}
            />
            <span aria-hidden>{view.isActive ? 'Recibiendo mensajes' : 'Pausado: el bot no responde'}</span>
          </div>
        ) : null}
      </header>

      {view.webhook ? (
        <Tabs
          value={section}
          onValueChange={(value) => setSection(value === 'webhook' ? 'webhook' : 'credentials')}
          className="flex min-h-0 flex-1 flex-col"
        >
          <TabsList aria-label={`Configuración de ${CHANNEL_LABEL[view.channel]}`} className="mx-5 mt-4 self-start">
            <TabsTrigger value="credentials">Credenciales</TabsTrigger>
            <TabsTrigger value="webhook">Webhook Meta</TabsTrigger>
          </TabsList>
          {/* Kept mounted: what was typed survives a look at the webhook. */}
          <TabsContent
            value="credentials"
            forceMount
            className="min-h-0 flex-1 overflow-y-auto p-5 data-[state=inactive]:hidden"
          >
            {credentials}
          </TabsContent>
          <TabsContent value="webhook" className="min-h-0 flex-1 overflow-y-auto p-5">
            <WebhookSetup webhook={view.webhook} />
          </TabsContent>
        </Tabs>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto p-5">{credentials}</div>
      )}

      <footer className="grid gap-2 border-t p-5">
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Lock className="h-3 w-3" aria-hidden />
          Los secretos se guardan cifrados y nunca se vuelven a mostrar completos.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" form={formId} disabled={save.isPending}>
            {save.isPending ? 'Guardando…' : view.isConfigured ? 'Guardar' : 'Conectar'}
          </Button>
          {view.isConfigured ? (
            <Button variant="outline" disabled={test.isPending} onClick={() => test.mutate()}>
              {test.isPending ? 'Probando…' : 'Probar conexión'}
            </Button>
          ) : null}
          <span role="status" className="text-sm text-muted-foreground">
            {save.isSuccess && !form.formState.isDirty ? 'Guardado' : ''}
          </span>
        </div>
      </footer>
    </Card>
  );
}
