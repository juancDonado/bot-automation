import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Trash2, Workflow } from 'lucide-react';
import { useId, useState } from 'react';
import type { Tool } from '@/domain/tool';
import { FormAlert } from '@/ui/components/form-alert';
import { EmptyState, ErrorState, LoadingState } from '@/ui/components/query-states';
import { ActiveBadge } from '@/ui/components/subscription-badge';
import { Badge } from '@/ui/components/ui/badge';
import { Button } from '@/ui/components/ui/button';
import { Card } from '@/ui/components/ui/card';
import { Dialog, DialogActions } from '@/ui/components/ui/dialog';
import { GENERIC_SAVE_ERROR } from '@/ui/lib/form-errors';
import { useServices } from '@/ui/services-context';
import { ToolFormDialog } from './tool-form-dialog';

function ToolItem({ tool, onEdit, onRemove }: { tool: Tool; onEdit: () => void; onRemove: () => void }) {
  return (
    <li aria-label={tool.name} className="flex min-w-0 items-start gap-3 rounded-lg border bg-card px-4 py-3">
      <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-md bg-muted" aria-hidden>
        <Workflow className="h-4 w-4 text-muted-foreground" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-sm font-medium">{tool.name}</span>
          {tool.countsAsLead ? <Badge tone="accent">Lead</Badge> : null}
          {tool.readOnly ? <Badge>Solo consulta</Badge> : null}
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
        <Button variant="ghost" size="icon" aria-label={`Editar ${tool.name}`} onClick={onEdit}>
          <Pencil className="h-4 w-4" aria-hidden />
        </Button>
        <Button variant="ghost" size="icon" aria-label={`Eliminar ${tool.name}`} onClick={onRemove}>
          <Trash2 className="h-4 w-4" aria-hidden />
        </Button>
      </span>
    </li>
  );
}

/** What the company's bot can do through external workflows, as a compact list. */
export function ToolsList({ tenantId }: { tenantId: string }) {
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
            Tools (n8n u otro)
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Acciones que el bot puede ejecutar con workflows externos.
          </p>
        </div>
        <Button variant="outline" onClick={() => setEditing(null)}>
          + Agregar tool
        </Button>
      </header>
      {query.isPending ? (
        <LoadingState label="Cargando tools…" />
      ) : query.isError ? (
        <ErrorState message="No pudimos cargar las tools" onRetry={() => void query.refetch()} />
      ) : query.data.length === 0 ? (
        <EmptyState message="Esta empresa todavía no tiene tools" />
      ) : (
        <ul aria-label="Tools" className="grid min-h-0 grid-cols-1 gap-2 overflow-y-auto">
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
        title={removing ? `Eliminar ${removing.name}` : 'Eliminar tool'}
        description="El bot deja de poder usarla. Las ejecuciones pasadas quedan en el historial de las conversaciones."
      >
        {remove.isError ? <FormAlert>{GENERIC_SAVE_ERROR}</FormAlert> : null}
        <DialogActions>
          <Button variant="outline" onClick={() => setRemoving(null)}>
            Cancelar
          </Button>
          <Button variant="danger" disabled={remove.isPending} onClick={() => removing && remove.mutate(removing)}>
            {remove.isPending ? 'Eliminando…' : 'Eliminar'}
          </Button>
        </DialogActions>
      </Dialog>
    </Card>
  );
}
