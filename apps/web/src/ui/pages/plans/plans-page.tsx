import { useQuery } from '@tanstack/react-query';
import { Pencil } from 'lucide-react';
import { useState } from 'react';
import { formatMoney } from '@/domain/money';
import type { Plan } from '@/domain/plan';
import { PageHeader } from '@/ui/components/page-header';
import { EmptyState, ErrorState, LoadingState } from '@/ui/components/query-states';
import { ActiveBadge } from '@/ui/components/subscription-badge';
import { Button } from '@/ui/components/ui/button';
import { Card } from '@/ui/components/ui/card';
import { Table, Td, Th, Tr } from '@/ui/components/ui/table';
import { useServices } from '@/ui/services-context';
import { PlanFormDialog } from './plan-form-dialog';

export function PlansPage() {
  const { plans } = useServices();
  const query = useQuery({ queryKey: ['plans'], queryFn: () => plans.list() });
  // undefined: closed; null: creating; a plan: editing it.
  const [editing, setEditing] = useState<Plan | null | undefined>(undefined);

  return (
    <>
      <PageHeader
        title="Planes"
        description="Lo que ofrecés a las empresas"
        actions={<Button onClick={() => setEditing(null)}>+ Nuevo plan</Button>}
      />
      <Card className="overflow-hidden">
        {query.isPending ? (
          <LoadingState label="Cargando planes…" />
        ) : query.isError ? (
          <ErrorState message="No pudimos cargar los planes" onRetry={() => void query.refetch()} />
        ) : query.data.length === 0 ? (
          <EmptyState message="Todavía no hay planes" />
        ) : (
          <Table aria-label="Planes">
            <thead>
              <Tr>
                <Th>Nombre</Th>
                <Th>Precio mensual</Th>
                <Th>Descripción</Th>
                <Th>Estado</Th>
                <Th>
                  <span className="sr-only">Acciones</span>
                </Th>
              </Tr>
            </thead>
            <tbody>
              {query.data.map((plan) => (
                <Tr key={plan.id}>
                  <Td className="font-semibold">{plan.name}</Td>
                  <Td className="tabular-nums">{formatMoney(plan.monthlyPrice, plan.currency)}</Td>
                  <Td className="text-muted-foreground">{plan.description || '—'}</Td>
                  <Td>
                    <ActiveBadge isActive={plan.isActive} feminine={false} />
                  </Td>
                  <Td className="text-right">
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Editar ${plan.name}`}
                      onClick={() => setEditing(plan)}
                    >
                      <Pencil className="h-4 w-4" aria-hidden />
                    </Button>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      <PlanFormDialog
        // A fresh form per plan, so one never shows the values typed for another.
        key={editing === undefined ? 'closed' : (editing?.id ?? 'new')}
        plan={editing ?? null}
        open={editing !== undefined}
        onOpenChange={(open) => {
          if (!open) setEditing(undefined);
        }}
      />
    </>
  );
}
