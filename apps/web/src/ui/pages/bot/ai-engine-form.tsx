import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { useForm } from 'react-hook-form';
import {
  acceptsApiKey,
  AI_MODEL_SUGGESTIONS,
  AI_PROVIDER_LABEL,
  AI_PROVIDERS,
  buildAiEngineSave,
  needsBaseUrl,
  storedKeyApplies,
  type AiEngineForm as FormValues,
  type AiEngineSaveInput,
  type AiEngineView,
} from '@/domain/ai-engine';
import { Field } from '@/ui/components/field';
import { FormAlert } from '@/ui/components/form-alert';
import { ErrorState, LoadingState } from '@/ui/components/query-states';
import { SecretField } from '@/ui/components/secret-field';
import { Button } from '@/ui/components/ui/button';
import { Card } from '@/ui/components/ui/card';
import { SELECT_CLASS } from '@/ui/components/ui/field-class';
import { Input } from '@/ui/components/ui/input';
import { applyApiError } from '@/ui/lib/form-errors';
import { formatDateTime } from '@/ui/lib/format';
import { aiEngineKey } from '@/ui/query-keys';
import { useServices } from '@/ui/services-context';

const NO_TOOLS = 'Conectado, pero este modelo no usa herramientas: no va a poder registrar leads ni derivar a humano';

function formValues(view: AiEngineView): FormValues {
  return {
    provider: view.provider,
    model: view.provider === 'PLATFORM' ? '' : view.model,
    baseUrl: view.baseUrl ?? '',
    apiKey: '',
  };
}

/** Platform admin only: the company's own LLM provider, model and key (or the platform's). */
export function AiEngineForm({ tenantId }: { tenantId: string }) {
  const { aiEngine } = useServices();
  const query = useQuery({ queryKey: aiEngineKey(tenantId), queryFn: () => aiEngine.get(tenantId) });

  return (
    <Card role="region" aria-labelledby="ai-engine-title" className="grid gap-4 p-6">
      <div>
        <h2 id="ai-engine-title" className="text-base font-semibold">
          Motor de IA
        </h2>
        <p className="mt-0.5 text-xs text-muted-foreground">
          El modelo que responde a los clientes de esta empresa. Con su propia cuenta, el consumo lo paga la empresa.
        </p>
      </div>
      {query.isPending ? (
        <LoadingState label="Cargando motor de IA…" />
      ) : query.isError ? (
        <ErrorState message="No pudimos cargar el motor de IA" onRetry={() => void query.refetch()} />
      ) : (
        // Keyed by the saved state: after a save the form starts again from what the API returned.
        <EngineForm
          key={`${query.data.provider}-${query.data.apiKeyMasked ?? ''}`}
          tenantId={tenantId}
          view={query.data}
        />
      )}
    </Card>
  );
}

function EngineForm({ tenantId, view }: { tenantId: string; view: AiEngineView }) {
  const modelsId = useId();
  const { aiEngine } = useServices();
  const queryClient = useQueryClient();
  const form = useForm<FormValues>({ defaultValues: formValues(view) });
  const [formError, setFormError] = useState<string | null>(null);
  const provider = form.watch('provider');

  const save = useMutation({
    mutationFn: (input: AiEngineSaveInput) => aiEngine.save(tenantId, input),
    onSuccess: (saved) => {
      queryClient.setQueryData(aiEngineKey(tenantId), saved);
      // Saving only the model or URL keeps this form mounted: start again from what was saved.
      form.reset(formValues(saved));
      test.reset();
    },
    onError: (error) => setFormError(applyApiError(error, form.setError, { fields: ['model', 'baseUrl', 'apiKey'] })),
  });
  const test = useMutation({
    mutationFn: () => aiEngine.test(tenantId),
    // A failed test records the engine's last error: show it here and on the dashboard.
    onSettled: () => queryClient.invalidateQueries({ queryKey: aiEngineKey(tenantId) }),
  });
  // The test uses the saved configuration, not what is being edited.
  const unsaved = form.formState.isDirty;

  const submit = form.handleSubmit((values) => {
    setFormError(null);
    const result = buildAiEngineSave(view, values);
    if (!result.ok) {
      for (const field of result.missing) form.setError(field, { message: 'Completá este campo' });
      return;
    }
    save.mutate(result.input);
  });

  const suggestions = AI_MODEL_SUGGESTIONS[provider] ?? [];

  return (
    <form className="grid gap-3" noValidate onSubmit={(event) => void submit(event)}>
      {view.lastError ? (
        <FormAlert>
          Último error ({formatDateTime(view.lastError.at)}): {view.lastError.message}
        </FormAlert>
      ) : null}
      {formError ? <FormAlert>{formError}</FormAlert> : null}

      <Field
        label="Proveedor"
        hint={provider === 'PLATFORM' ? `Usa el modelo de la plataforma (${view.model}).` : undefined}
      >
        <select className={SELECT_CLASS} {...form.register('provider')}>
          {AI_PROVIDERS.map((choice) => (
            <option key={choice} value={choice}>
              {AI_PROVIDER_LABEL[choice]}
            </option>
          ))}
        </select>
      </Field>

      {provider !== 'PLATFORM' ? (
        <Field label="Modelo" error={form.formState.errors.model?.message}>
          <Input autoComplete="off" list={modelsId} {...form.register('model')} />
        </Field>
      ) : null}
      <datalist id={modelsId}>
        {suggestions.map((model) => (
          <option key={model} value={model} />
        ))}
      </datalist>

      {needsBaseUrl(provider) ? (
        <Field
          label="URL base"
          error={form.formState.errors.baseUrl?.message}
          hint="https:// y accesible desde internet (por ejemplo, tu Ollama detrás de un proxy)."
        >
          <Input type="url" autoComplete="off" placeholder="https://…/v1" {...form.register('baseUrl')} />
        </Field>
      ) : null}

      {acceptsApiKey(provider) ? (
        <SecretField
          label="API key"
          // The stored key belongs to the saved server only: another provider or URL starts empty.
          masked={storedKeyApplies(view, { provider, baseUrl: form.watch('baseUrl') }) ? view.apiKeyMasked : null}
          error={form.formState.errors.apiKey?.message}
          {...form.register('apiKey')}
        />
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? 'Guardando…' : 'Guardar motor'}
        </Button>
        <Button variant="outline" disabled={test.isPending || unsaved} onClick={() => test.mutate()}>
          {test.isPending ? 'Probando…' : 'Probar conexión'}
        </Button>
        <span role="status" className="text-sm text-muted-foreground">
          {save.isSuccess && !form.formState.isDirty ? 'Guardado' : ''}
        </span>
      </div>
      {unsaved ? <p className="text-xs text-muted-foreground">Guardá los cambios para probarlos.</p> : null}
      {test.isError ? <FormAlert>No se pudo probar la conexión, probá de nuevo</FormAlert> : null}
      {test.data ? (
        test.data.ok ? (
          test.data.supportsTools ? (
            <FormAlert tone="info">Conexión correcta ({test.data.latencyMs} ms)</FormAlert>
          ) : (
            <FormAlert>{NO_TOOLS}</FormAlert>
          )
        ) : (
          <FormAlert>El proveedor respondió: {test.data.reason}</FormAlert>
        )
      ) : null}
    </form>
  );
}
