import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Trash2, Workflow } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Tool } from '@/domain/tool';
import { FormAlert } from '@/ui/components/form-alert';
import { EmptyState, ErrorState, LoadingState } from '@/ui/components/query-states';
import { ActiveBadge } from '@/ui/components/subscription-badge';
import { Badge } from '@/ui/components/ui/badge';
import { Button } from '@/ui/components/ui/button';
import { Card } from '@/ui/components/ui/card';
import { Dialog, DialogActions } from '@/ui/components/ui/dialog';
import { genericSaveError } from '@/ui/lib/form-errors';
import { useServices } from '@/ui/services-context';
import { ToolFormDialog } from './tool-form-dialog';

function ToolItem({ tool, onEdit, onRemove }: { tool: Tool; onEdit: () => void; onRemove: () => void }) {
  const { t } = useTranslation();
  return (
    <li aria-label={tool.name} className="flex min-w-0 items-start gap-3 rounded-lg border bg-card px-4 py-3">
      <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-md bg-muted" aria-hidden>
        <Workflow className="h-4 w-4 text-muted-foreground" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-sm font-medium">{tool.name}</span>
          {tool.countsAsLead ? <Badge tone="accent">{t('conversations.list.lead')}</Badge> : null}
          {tool.readOnly ? <Badge>{t('bot.tools.readOnly')}</Badge> : null}
          <ActiveBadge isActive={tool.isActive} />
        </div>
        <p className="mt-0.5 truncate text-sm text-muted-foreground" title={tool.description}>
          {tool.description}
        </p>
        <p className="mt-0.5 truncate font-mono text-xs text-muted-foreground" title={tool.webhookUrl}>
          {tool.webhookUrl}
        </p>
      </div>
      <span className="flex shrink-0 gap-1">
        <Button
          variant="ghost"
          size="icon"
          aria-label={t('companies.editCompany', { name: tool.name })}
          onClick={onEdit}
        >
          <Pencil className="h-4 w-4" aria-hidden />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label={t('bot.tools.removeTool', { name: tool.name })}
          onClick={onRemove}
        >
          <Trash2 className="h-4 w-4" aria-hidden />
        </Button>
      </span>
    </li>
  );
}

/** What the company's bot can do through external workflows, as a compact list. */
export function ToolsList({ tenantId }: { tenantId: string }) {
  const { t } = useTranslation();
  const titleId = useId();
  const { tools } = useServices();
  const queryClient = useQueryClient();
  const key = ['tools', tenantId] as const;
  const query = useQuery({ queryKey: key, queryFn: () => tools.list(tenantId) });
  // undefined: closed; null: creating; a tool: editing it.
  const [editing, setEditing] = useState<Tool | null | undefined>(undefined);
  const [removing, setRemoving] = useState<Tool | null>(null);

  const remove = useMutation({
    mutationFn: (tool: Tool) => tools.remove(tenantId, tool.id),
    onSuccess: (_, tool) => {
      queryClient.setQueryData<Tool[]>(key, (current = []) => current.filter((item) => item.id !== tool.id));
      setRemoving(null);
    },
  });

  return (
    <Card role="region" aria-labelledby={titleId} className="flex max-h-full min-h-0 flex-col gap-4 p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id={titleId} className="text-base font-semibold">
            {t('bot.tools.title')}
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">{t('bot.tools.hint')}</p>
        </div>
        <Button variant="outline" onClick={() => setEditing(null)}>
          {t('bot.tools.add')}
        </Button>
      </header>
      {query.isPending ? (
        <LoadingState label={t('bot.tools.loading')} />
      ) : query.isError ? (
        <ErrorState message={t('bot.tools.failed')} onRetry={() => void query.refetch()} />
      ) : query.data.length === 0 ? (
        <EmptyState message={t('bot.tools.empty')} />
      ) : (
        <ul aria-label={t('bot.tabs.tools')} className="grid min-h-0 grid-cols-1 gap-2 overflow-y-auto">
          {query.data.map((tool) => (
            <ToolItem key={tool.id} tool={tool} onEdit={() => setEditing(tool)} onRemove={() => setRemoving(tool)} />
          ))}
        </ul>
      )}

      <ToolFormDialog
        key={editing === undefined ? 'closed' : (editing?.id ?? 'new')}
        tenantId={tenantId}
        tool={editing ?? null}
        open={editing !== undefined}
        onOpenChange={(open) => {
          if (!open) setEditing(undefined);
        }}
      />
      <Dialog
        open={removing !== null}
        onOpenChange={(open) => {
          if (!open) setRemoving(null);
          remove.reset();
        }}
        title={removing ? t('bot.tools.removeTool', { name: removing.name }) : t('bot.tools.remove')}
        description={t('bot.tools.removeDescription')}
      >
        {remove.isError ? <FormAlert>{genericSaveError()}</FormAlert> : null}
        <DialogActions>
          <Button variant="outline" onClick={() => setRemoving(null)}>
            {t('common.cancel')}
          </Button>
          <Button variant="danger" disabled={remove.isPending} onClick={() => removing && remove.mutate(removing)}>
            {remove.isPending ? t('bot.tools.removing') : t('common.delete')}
          </Button>
        </DialogActions>
      </Dialog>
    </Card>
  );
}
