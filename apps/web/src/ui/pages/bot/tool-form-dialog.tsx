import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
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
import { WEBHOOK_URL_ERROR } from './handoff-webhook-form';

const DEFAULT_SCHEMA = '{\n  "type": "object",\n  "properties": {}\n}';

/** `requireSecret`: a new tool needs one; an existing one keeps its own when left empty. */
function toolSchema(requireSecret: boolean) {
  return z.object({
    name: z.string().trim().regex(TOOL_NAME_PATTERN, 'Usá letras, números, _ o - (hasta 64, sin espacios)'),
    description: z.string().trim().min(1, 'Contale a la IA cuándo usarla').max(1000, 'Usá hasta 1000 caracteres'),
    parameters: z.string().superRefine((text, context) => {
      const result = parseParametersSchema(text);
      if (!result.ok) context.addIssue({ code: z.ZodIssueCode.custom, message: result.error });
    }),
    webhookUrl: z.string().trim().refine(isAllowedWebhookUrl, WEBHOOK_URL_ERROR),
    webhookSecret: requireSecret ? z.string().trim().min(1, 'Ingresá el secreto') : z.string().trim(),
    timeoutMs: z.coerce
      .number({ invalid_type_error: 'Ingresá un número' })
      .int('Ingresá un número entero')
      .min(MIN_TOOL_TIMEOUT_MS, `Entre ${MIN_TOOL_TIMEOUT_MS} y ${MAX_TOOL_TIMEOUT_MS}`)
      .max(MAX_TOOL_TIMEOUT_MS, `Entre ${MIN_TOOL_TIMEOUT_MS} y ${MAX_TOOL_TIMEOUT_MS}`),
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
  const { tools } = useServices();
  const queryClient = useQueryClient();
  const form = useForm<ToolForm>({ resolver: zodResolver(toolSchema(tool === null)), values: formValues(tool) });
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
          conflict: 'Esta empresa ya tiene una tool con ese nombre',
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
      title={tool ? 'Editar tool' : 'Nueva tool'}
      description="Una acción que el bot puede pedirle a un workflow externo (n8n, Make, Zapier…)."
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
        <Field label="Nombre" error={error('name')} hint="Lo ve la IA, por ejemplo registrar_lead.">
          <Input autoComplete="off" autoFocus className="font-mono" {...form.register('name')} />
        </Field>
        <Field label="Descripción" error={error('description')} hint="Cuándo usarla y cuándo no.">
          <Textarea {...form.register('description')} />
        </Field>
        <Field label="Parámetros (JSON Schema)" error={error('parameters')}>
          <Textarea className="min-h-36 font-mono text-xs" spellCheck={false} {...form.register('parameters')} />
        </Field>
        <Field label="URL del webhook" error={error('webhookUrl')}>
          <Input type="url" autoComplete="off" placeholder="https://…" {...form.register('webhookUrl')} />
        </Field>
        <SecretField
          label="Secreto del webhook"
          masked={tool?.webhookSecretMasked}
          error={error('webhookSecret')}
          {...form.register('webhookSecret')}
        />
        <Field label="Tiempo máximo (ms)" error={error('timeoutMs')}>
          <Input type="number" inputMode="numeric" {...form.register('timeoutMs')} />
        </Field>
        <div className="flex flex-wrap gap-6 text-sm">
          <label className="flex items-center gap-2">
            <input type="checkbox" className="h-4 w-4 accent-[rgb(var(--primary))]" {...form.register('isActive')} />
            Activa
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              className="h-4 w-4 accent-[rgb(var(--primary))]"
              {...form.register('countsAsLead')}
            />
            Cuenta como lead
          </label>
          <label
            className="flex items-center gap-2"
            title="Solo lee datos (por ejemplo, buscar en el catálogo): Prueba tu bot la ejecuta de verdad en vez de simularla."
          >
            <input type="checkbox" className="h-4 w-4 accent-[rgb(var(--primary))]" {...form.register('readOnly')} />
            Solo consulta
          </label>
        </div>
        <DialogActions>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? 'Guardando…' : tool ? 'Guardar' : 'Crear tool'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
