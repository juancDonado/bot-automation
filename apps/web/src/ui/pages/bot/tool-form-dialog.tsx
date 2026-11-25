import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { TFunction } from 'i18next';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import {
  DEFAULT_TOOL_TIMEOUT_MS,
  isAllowedWebhookUrl,
  MAX_TOOL_TIMEOUT_MS,
  MIN_TOOL_TIMEOUT_MS,
  parseParametersSchema,
  TOOL_NAME_PATTERN,
  type Tool,
  type ToolInput,
} from '@/domain/tool';
import { Field } from '@/ui/components/field';
import { FormAlert } from '@/ui/components/form-alert';
import { SecretField } from '@/ui/components/secret-field';
import { Button } from '@/ui/components/ui/button';
import { Dialog, DialogActions } from '@/ui/components/ui/dialog';
import { Input } from '@/ui/components/ui/input';
import { Textarea } from '@/ui/components/ui/textarea';
import { applyApiError } from '@/ui/lib/form-errors';
import { useServices } from '@/ui/services-context';

const DEFAULT_SCHEMA = '{\n  "type": "object",\n  "properties": {}\n}';

/** `requireSecret`: a new tool needs one; an existing one keeps its own when left empty. */
function toolSchema(requireSecret: boolean, t: TFunction) {
  const between = t('bot.tools.form.timeoutRange', { min: MIN_TOOL_TIMEOUT_MS, max: MAX_TOOL_TIMEOUT_MS });
  return z.object({
    name: z.string().trim().regex(TOOL_NAME_PATTERN, t('bot.tools.form.nameInvalid')),
    description: z
      .string()
      .trim()
      .min(1, t('bot.tools.form.descriptionRequired'))
      .max(1000, t('users.form.maxLength', { count: 1000 })),
    parameters: z.string().superRefine((text, context) => {
      const result = parseParametersSchema(text);
      if (!result.ok)
        context.addIssue({ code: z.ZodIssueCode.custom, message: t(`bot.tools.form.schema.${result.error}`) });
    }),
    webhookUrl: z.string().trim().refine(isAllowedWebhookUrl, t('bot.webhookUrlInvalid')),
    webhookSecret: requireSecret ? z.string().trim().min(1, t('bot.tools.form.secretRequired')) : z.string().trim(),
    timeoutMs: z.coerce
      .number({ invalid_type_error: t('bot.tools.form.number') })
      .int(t('bot.tools.form.integer'))
      .min(MIN_TOOL_TIMEOUT_MS, between)
      .max(MAX_TOOL_TIMEOUT_MS, between),
    isActive: z.boolean(),
    countsAsLead: z.boolean(),
    readOnly: z.boolean(),
  });
}
type ToolForm = z.infer<ReturnType<typeof toolSchema>>;

function formValues(tool: Tool | null): ToolForm {
  return tool
    ? {
        name: tool.name,
        description: tool.description,
        parameters: JSON.stringify(tool.parametersSchema, null, 2),
        webhookUrl: tool.webhookUrl,
        webhookSecret: '',
        timeoutMs: tool.timeoutMs,
        isActive: tool.isActive,
        countsAsLead: tool.countsAsLead,
        readOnly: tool.readOnly,
      }
    : {
        name: '',
        description: '',
        parameters: DEFAULT_SCHEMA,
        webhookUrl: '',
        webhookSecret: '',
        timeoutMs: DEFAULT_TOOL_TIMEOUT_MS,
        isActive: true,
        countsAsLead: false,
        readOnly: false,
      };
}

function toInput(values: ToolForm): Partial<ToolInput> {
  const parsed = parseParametersSchema(values.parameters);
  return {
    name: values.name,
    description: values.description,
    parametersSchema: parsed.ok ? parsed.schema : {},
    webhookUrl: values.webhookUrl,
    // An empty secret is not sent: on edit the stored one is kept.
    ...(values.webhookSecret && { webhookSecret: values.webhookSecret }),
    timeoutMs: values.timeoutMs,
    isActive: values.isActive,
    countsAsLead: values.countsAsLead,
    readOnly: values.readOnly,
  };
}

interface ToolFormDialogProps {
  tenantId: string;
  /** The tool to edit; null to create one. */
  tool: Tool | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ToolFormDialog({ tenantId, tool, open, onOpenChange }: ToolFormDialogProps) {
  const { t } = useTranslation();
  const { tools } = useServices();
  const queryClient = useQueryClient();
  const schema = useMemo(() => toolSchema(tool === null, t), [tool, t]);
  const form = useForm<ToolForm>({ resolver: zodResolver(schema), values: formValues(tool) });
  const [formError, setFormError] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: (values: ToolForm) =>
      tool ? tools.update(tenantId, tool.id, toInput(values)) : tools.create(tenantId, toInput(values) as ToolInput),
    onSuccess: (saved) => {
      queryClient.setQueryData<Tool[]>(['tools', tenantId], (current = []) =>
        tool ? current.map((item) => (item.id === saved.id ? saved : item)) : [...current, saved],
      );
      onOpenChange(false);
    },
    onError: (error) =>
      setFormError(
        applyApiError(error, form.setError, {
          fields: ['name', 'description', 'webhookUrl', 'webhookSecret', 'timeoutMs'],
          conflict: t('bot.tools.form.nameTaken'),
        }),
      ),
  });

  const error = (name: keyof ToolForm) => form.formState.errors[name]?.message;
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setFormError(null);
        if (!next) form.reset();
        onOpenChange(next);
      }}
      title={tool ? t('bot.tools.form.editTitle') : t('bot.tools.form.newTitle')}
      description={t('bot.tools.form.description')}
      className="max-w-2xl"
    >
      <form
        noValidate
        className="grid gap-4"
        onSubmit={(event) =>
          void form.handleSubmit((values) => {
            setFormError(null);
            save.mutate(values);
          })(event)
        }
      >
        {formError ? <FormAlert>{formError}</FormAlert> : null}
        <Field label={t('bot.tools.form.name')} error={error('name')} hint={t('bot.tools.form.nameHint')}>
          <Input autoComplete="off" autoFocus className="font-mono" {...form.register('name')} />
        </Field>
        <Field
          label={t('bot.tools.form.descriptionLabel')}
          error={error('description')}
          hint={t('bot.tools.form.descriptionHint')}
        >
          <Textarea {...form.register('description')} />
        </Field>
        <Field label={t('bot.tools.form.parameters')} error={error('parameters')}>
          <Textarea className="min-h-36 font-mono text-xs" spellCheck={false} {...form.register('parameters')} />
        </Field>
        <Field label={t('bot.webhookUrl')} error={error('webhookUrl')}>
          <Input type="url" autoComplete="off" placeholder="https://…" {...form.register('webhookUrl')} />
        </Field>
        <SecretField
          label={t('bot.webhookSecret')}
          masked={tool?.webhookSecretMasked}
          error={error('webhookSecret')}
          {...form.register('webhookSecret')}
        />
        <Field label={t('bot.tools.form.timeout')} error={error('timeoutMs')}>
          <Input type="number" inputMode="numeric" {...form.register('timeoutMs')} />
        </Field>
        <div className="flex flex-wrap gap-6 text-sm">
          <label className="flex items-center gap-2">
            <input type="checkbox" className="h-4 w-4 accent-[rgb(var(--primary))]" {...form.register('isActive')} />
            {t('common.activeFeminine')}
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              className="h-4 w-4 accent-[rgb(var(--primary))]"
              {...form.register('countsAsLead')}
            />
            {t('bot.tools.form.countsAsLead')}
          </label>
          <label className="flex items-center gap-2" title={t('bot.tools.form.readOnlyHint')}>
            <input type="checkbox" className="h-4 w-4 accent-[rgb(var(--primary))]" {...form.register('readOnly')} />
            {t('bot.tools.readOnly')}
          </label>
        </div>
        <DialogActions>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? t('common.saving') : tool ? t('common.save') : t('bot.tools.form.create')}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
