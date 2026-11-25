import { useMutation, useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { FileText } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '@/application/errors';
import { missingVariables, renderTemplate, type MessageTemplate } from '@/domain/message-template';
import { can } from '@/domain/permissions';
import { ChatText } from '@/ui/components/chat-text';
import { FormAlert } from '@/ui/components/form-alert';
import { LoadingState } from '@/ui/components/query-states';
import { Badge } from '@/ui/components/ui/badge';
import { Button } from '@/ui/components/ui/button';
import { Dialog, DialogActions } from '@/ui/components/ui/dialog';
import { Input } from '@/ui/components/ui/input';
import { cn } from '@/ui/lib/cn';
import { apiErrorMessage } from '@/ui/lib/form-errors';
import { useServices } from '@/ui/services-context';
import { useSession } from '@/ui/session';

interface TemplateButtonProps {
  tenantId: string;
  conversationId: string;
  /** Runs after Meta accepted the template (refresh the conversation). */
  onSent: () => void;
}

/** "Enviar plantilla": the way to write again once the 24 h window of WhatsApp is over. */
export function TemplateButton({ tenantId, conversationId, onSent }: TemplateButtonProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        <FileText className="h-3.5 w-3.5" aria-hidden />
        {t('conversations.templates.open')}
      </Button>
      {open ? (
        <TemplateDialog
          tenantId={tenantId}
          conversationId={conversationId}
          onClose={() => setOpen(false)}
          onSent={() => {
            setOpen(false);
            onSent();
          }}
        />
      ) : null}
    </>
  );
}

const templateKey = (template: MessageTemplate) => `${template.name}:${template.language}`;

interface TemplateDialogProps {
  tenantId: string;
  conversationId: string;
  onClose: () => void;
  onSent: () => void;
}

/** Pick an approved template, fill its variables and see what the customer will read. */
function TemplateDialog({ tenantId, conversationId, onClose, onSent }: TemplateDialogProps) {
  const { t } = useTranslation();
  const { conversations, whatsAppTemplates } = useServices();
  const user = useSession();
  const [search, setSearch] = useState('');
  const [chosenKey, setChosenKey] = useState<string | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});

  const templates = useQuery({
    queryKey: ['whatsapp-templates', tenantId],
    queryFn: () => whatsAppTemplates.list(tenantId),
    retry: false,
  });
  const send = useMutation({
    mutationFn: (template: MessageTemplate) =>
      conversations.sendTemplate(tenantId, conversationId, {
        name: template.name,
        language: template.language,
        parameters: Object.fromEntries(
          template.variables.map((variable) => [variable, values[variable]?.trim() ?? '']),
        ),
      }),
    onSuccess: onSent,
  });

  const all = templates.data ?? [];
  const query = search.trim().toLowerCase();
  const shown = all.filter((template) => template.name.toLowerCase().includes(query));
  const chosen = all.find((template) => templateKey(template) === chosenKey) ?? null;
  const missing = chosen ? missingVariables(chosen, values) : [];

  return (
    <Dialog
      open
      onOpenChange={(open) => (open ? undefined : onClose())}
      title={t('conversations.templates.title')}
      description={t('conversations.templates.hint')}
      className="max-w-2xl"
    >
      {templates.isPending ? <LoadingState label={t('conversations.templates.loading')} /> : null}
      {templates.isError ? (
        <ListError error={templates.error} tenantId={tenantId} canManage={can(user, 'channels.manage')} />
      ) : null}
      {templates.isSuccess ? (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Input
              type="search"
              aria-label={t('conversations.templates.search')}
              placeholder={t('conversations.templates.search')}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            {shown.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {all.length === 0 ? t('conversations.templates.none') : t('common.noResults')}
              </p>
            ) : (
              <ul className="max-h-72 space-y-1 overflow-y-auto">
                {shown.map((template) => (
                  <li key={templateKey(template)}>
                    <button
                      type="button"
                      disabled={!template.supported}
                      aria-pressed={templateKey(template) === chosenKey}
                      onClick={() => {
                        setChosenKey(templateKey(template));
                        setValues({});
                      }}
                      className={cn(
                        'w-full rounded-lg border px-3 py-2 text-left text-sm transition-colors',
                        'disabled:cursor-not-allowed disabled:opacity-60',
                        templateKey(template) === chosenKey ? 'border-primary bg-primary/5' : 'hover:bg-muted',
                      )}
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="font-medium">{template.name}</span>
                        <Badge tone={template.category === 'MARKETING' ? 'warn' : 'info'}>
                          {t(`conversations.templates.category.${template.category}`)}
                        </Badge>
                      </span>
                      <span className="flex gap-2 text-xs text-muted-foreground">
                        <span>{template.language}</span>
                        {template.supported ? null : <span>{t('conversations.templates.unsupported')}</span>}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <p className="text-xs text-muted-foreground">{t('conversations.templates.cost')}</p>
          </div>

          <div className="space-y-3">
            {chosen === null ? (
              <p className="text-sm text-muted-foreground">{t('conversations.templates.pick')}</p>
            ) : (
              <>
                {chosen.variables.map((variable) => (
                  <label key={variable} className="block space-y-1 text-sm">
                    <span className="font-medium">{`{{${variable}}}`}</span>
                    <Input
                      value={values[variable] ?? ''}
                      onChange={(event) => setValues((current) => ({ ...current, [variable]: event.target.value }))}
                    />
                  </label>
                ))}
                <div>
                  <p className="mb-1 text-xs font-medium text-muted-foreground">
                    {t('conversations.templates.preview')}
                  </p>
                  <div className="rounded-xl rounded-tr-sm bg-primary px-3.5 py-2.5 text-sm text-primary-foreground">
                    <ChatText text={renderTemplate(chosen, values)} />
                    {chosen.buttons.length > 0 ? (
                      <p className="mt-2 border-t border-primary-foreground/20 pt-2 text-xs">
                        {chosen.buttons.join(' · ')}
                      </p>
                    ) : null}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      ) : null}

      {send.isError ? (
        <FormAlert>{apiErrorMessage(send.error, t('conversations.templates.sendFailed'))}</FormAlert>
      ) : null}
      <DialogActions>
        <Button variant="outline" onClick={onClose}>
          {t('common.cancel')}
        </Button>
        <Button
          disabled={chosen === null || missing.length > 0 || send.isPending}
          onClick={() => (chosen ? send.mutate(chosen) : undefined)}
        >
          {send.isPending ? t('conversations.templates.sending') : t('conversations.templates.send')}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function ListError({ error, tenantId, canManage }: { error: unknown; tenantId: string; canManage: boolean }) {
  const { t } = useTranslation();
  const notConfigured = error instanceof ApiError && error.code === 'TEMPLATES_NOT_CONFIGURED';
  return (
    <FormAlert>
      {apiErrorMessage(error, t('conversations.templates.loadFailed'))}
      {notConfigured && canManage ? (
        <>
          {' '}
          <Link to="/t/$tenantId/channels" params={{ tenantId }} className="font-semibold underline">
            {t('conversations.templates.goToChannels')}
          </Link>
        </>
      ) : null}
    </FormAlert>
  );
}
