import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { TFunction } from 'i18next';
import { useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import type { TenantBotSettings, TenantPatch, TenantView } from '@/domain/tenant';
import { isAllowedWebhookUrl } from '@/domain/tool';
import { Field } from '@/ui/components/field';
import { FormAlert } from '@/ui/components/form-alert';
import { SecretField } from '@/ui/components/secret-field';
import { Button } from '@/ui/components/ui/button';
import { Card } from '@/ui/components/ui/card';
import { Input } from '@/ui/components/ui/input';
import { applyApiError } from '@/ui/lib/form-errors';
import { useServices } from '@/ui/services-context';

function handoffSchema(t: TFunction) {
  return z.object({
    url: z
      .string()
      .trim()
      .refine((value) => value === '' || isAllowedWebhookUrl(value), t('bot.webhookUrlInvalid')),
    secret: z.string(),
  });
}
type HandoffForm = z.infer<ReturnType<typeof handoffSchema>>;

/** Where the company is notified when a conversation goes to a person (e.g. an n8n workflow). */
export function HandoffWebhookForm({ tenantId, settings }: { tenantId: string; settings: TenantBotSettings }) {
  const { t } = useTranslation();
  const titleId = useId();
  const { tenants } = useServices();
  const queryClient = useQueryClient();
  const schema = useMemo(() => handoffSchema(t), [t]);
  const form = useForm<HandoffForm>({
    resolver: zodResolver(schema),
    values: { url: settings.handoffWebhookUrl ?? '', secret: '' },
  });
  const [formError, setFormError] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: (patch: TenantPatch) => tenants.update(tenantId, patch),
    onSuccess: (company) => {
      queryClient.setQueryData<TenantView>(['tenant', tenantId], company);
      // Explicit reset: when only the secret changed, the new values equal the old
      // ones and react-hook-form would keep the typed secret on screen.
      form.reset({ url: company.bot?.handoffWebhookUrl ?? '', secret: '' });
    },
    onError: (error) => setFormError(applyApiError(error, form.setError)),
  });

  const submit = form.handleSubmit((values) => {
    setFormError(null);
    const secret = values.secret.trim();
    // Empty URL removes the webhook; an empty secret keeps the stored one.
    save.mutate({ handoffWebhookUrl: values.url || null, ...(secret && { handoffWebhookSecret: secret }) });
  });

  return (
    <Card role="region" aria-labelledby={titleId} className="grid gap-4 p-6">
      <div>
        <h2 id={titleId} className="text-base font-semibold">
          {t('bot.handoff.title')}
        </h2>
        <p className="mt-0.5 text-xs text-muted-foreground">{t('bot.handoff.hint')}</p>
      </div>
      <form noValidate className="grid gap-3" onSubmit={(event) => void submit(event)}>
        {formError ? <FormAlert>{formError}</FormAlert> : null}
        <Field label={t('bot.webhookUrl')} error={form.formState.errors.url?.message}>
          <Input type="url" autoComplete="off" placeholder="https://…" {...form.register('url')} />
        </Field>
        <SecretField
          label={t('bot.webhookSecret')}
          masked={settings.handoffWebhookSecretMasked}
          error={form.formState.errors.secret?.message}
          {...form.register('secret')}
        />
        <div className="flex items-center gap-3">
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? t('common.saving') : t('bot.handoff.save')}
          </Button>
          <span role="status" className="text-sm text-muted-foreground">
            {save.isSuccess && !form.formState.isDirty ? t('channels.saved') : ''}
          </span>
        </div>
      </form>
    </Card>
  );
}
