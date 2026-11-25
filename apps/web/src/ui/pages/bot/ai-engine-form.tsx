import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useForm } from 'react-hook-form';
import {
  acceptsApiKey,
  AI_MODEL_SUGGESTIONS,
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
import { Input } from '@/ui/components/ui/input';
import { SelectMenu } from '@/ui/components/ui/select-menu';
import { applyApiError } from '@/ui/lib/form-errors';
import { formatDateTime } from '@/ui/lib/format';
import { aiEngineKey } from '@/ui/query-keys';
import { useServices } from '@/ui/services-context';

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
  const { t } = useTranslation();
  const { aiEngine } = useServices();
  const query = useQuery({ queryKey: aiEngineKey(tenantId), queryFn: () => aiEngine.get(tenantId) });

  return (
    <Card role="region" aria-labelledby="ai-engine-title" className="grid gap-4 p-6">
      <div>
        <h2 id="ai-engine-title" className="text-base font-semibold">
          {t('bot.tabs.engine')}
        </h2>
        <p className="mt-0.5 text-xs text-muted-foreground">{t('bot.engine.hint')}</p>
      </div>
      {query.isPending ? (
        <LoadingState label={t('bot.engine.loading')} />
      ) : query.isError ? (
        <ErrorState message={t('bot.engine.failed')} onRetry={() => void query.refetch()} />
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
  const { t } = useTranslation();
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
      for (const field of result.missing) form.setError(field, { message: t('channels.required') });
      return;
    }
    save.mutate(result.input);
  });

  const suggestions = AI_MODEL_SUGGESTIONS[provider] ?? [];

  return (
    <form className="grid gap-3" noValidate onSubmit={(event) => void submit(event)}>
      {view.lastError ? (
        <FormAlert>
          {t('bot.engine.lastError', { at: formatDateTime(view.lastError.at), message: view.lastError.message })}
        </FormAlert>
      ) : null}
      {formError ? <FormAlert>{formError}</FormAlert> : null}

      <Field
        label={t('bot.engine.provider')}
        hint={provider === 'PLATFORM' ? t('bot.engine.platformModel', { model: view.model }) : undefined}
      >
        <SelectMenu
          value={provider}
          options={AI_PROVIDERS.map((choice) => ({ value: choice, label: t(`bot.engine.providers.${choice}`) }))}
          onChange={(choice) => form.setValue('provider', choice, { shouldDirty: true })}
        />
      </Field>

      {provider !== 'PLATFORM' ? (
        <Field label={t('bot.engine.model')} error={form.formState.errors.model?.message}>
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
          label={t('bot.engine.baseUrl')}
          error={form.formState.errors.baseUrl?.message}
          hint={t('bot.engine.baseUrlHint')}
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
          {save.isPending ? t('common.saving') : t('bot.engine.save')}
        </Button>
        <Button variant="outline" disabled={test.isPending || unsaved} onClick={() => test.mutate()}>
          {test.isPending ? t('channels.testing') : t('channels.test')}
        </Button>
        <span role="status" className="text-sm text-muted-foreground">
          {save.isSuccess && !form.formState.isDirty ? t('channels.saved') : ''}
        </span>
      </div>
      {unsaved ? <p className="text-xs text-muted-foreground">{t('bot.engine.saveToTest')}</p> : null}
      {test.isError ? <FormAlert>{t('channels.testFailed')}</FormAlert> : null}
      {test.data ? (
        test.data.ok ? (
          test.data.supportsTools ? (
            <FormAlert tone="info">{t('bot.engine.testOk', { ms: test.data.latencyMs })}</FormAlert>
          ) : (
            <FormAlert>{t('bot.engine.noTools')}</FormAlert>
          )
        ) : (
          <FormAlert>{t('bot.engine.providerSaid', { reason: test.data.reason })}</FormAlert>
        )
      ) : null}
    </form>
  );
}
