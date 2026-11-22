import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Trash2 } from 'lucide-react';
import { useId, useState } from 'react';
import type { Tool } from '@/domain/tool';
import { FormAlert } from '@/ui/components/form-alert';
import { EmptyState, ErrorState, LoadingState } from '@/ui/components/query-states';
import { ActiveBadge } from '@/ui/components/subscription-badge';
import { Badge } from '@/ui/components/ui/badge';
import { Button } from '@/ui/components/ui/button';
import { Card } from '@/ui/components/ui/card';
import { Dialog, DialogActions } from '@/ui/components/ui/dialog';
import { Table, Td, Th, Tr } from '@/ui/components/ui/table';
import { GENERIC_SAVE_ERROR } from '@/ui/lib/form-errors';
import { useServices } from '@/ui/services-context';
import { ToolFormDialog } from './tool-form-dialog';

/** What the company's bot can do through external workflows. */
export function ToolsTable({ tenantId }: { tenantId: string }) {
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
    <Card role="region" aria-labelledby={titleId} className="p-6">
      <header className="mb-3 flex flex-wrap items-center justify-between gap-3">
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
        <Table aria-label="Tools">
          <thead>
            <Tr>
              <Th>Nombre</Th>
              <Th>Descripción</Th>
              <Th>Webhook</Th>
              <Th>Lead</Th>
              <Th>Estado</Th>
              <Th>
                <span className="sr-only">Acciones</span>
              </Th>
            </Tr>
          </thead>
          <tbody>
            {query.data.map((tool) => (
              <Tr key={tool.id}>
                <Td className="font-mono text-xs">{tool.name}</Td>
                <Td className="max-w-xs truncate text-muted-foreground" title={tool.description}>
                  {tool.description}
                </Td>
                <Td className="max-w-[220px] truncate font-mono text-xs text-muted-foreground" title={tool.webhookUrl}>
                  {tool.webhookUrl}
                </Td>
                <Td>
                  {tool.countsAsLead ? (
                    <Badge tone="accent">Lead</Badge>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </Td>
                <Td>
                  <ActiveBadge isActive={tool.isActive} />
                </Td>
                <Td>
                  <span className="flex justify-end gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Editar ${tool.name}`}
                      onClick={() => setEditing(tool)}
                    >
                      <Pencil className="h-4 w-4" aria-hidden />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Eliminar ${tool.name}`}
                      onClick={() => setRemoving(tool)}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </Button>
                  </span>
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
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
