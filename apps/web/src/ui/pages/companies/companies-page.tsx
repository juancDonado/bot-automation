import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Pencil } from 'lucide-react';
import { useState } from 'react';
import { CHANNEL_LABEL } from '@/domain/channel';
import { formatUtcDay } from '@/domain/dates';
import { SubscriptionStatus } from '@/domain/subscription';
import { matchesTenantFilter, type TenantListFilter } from '@/domain/tenant';
import { PageHeader } from '@/ui/components/page-header';
import { Segmented } from '@/ui/components/segmented';
import { EmptyState, ErrorState, LoadingState } from '@/ui/components/query-states';
import { ActiveBadge, SubscriptionBadge } from '@/ui/components/subscription-badge';
import { Button } from '@/ui/components/ui/button';
import { Card } from '@/ui/components/ui/card';
import { Table, Td, Th, Tr } from '@/ui/components/ui/table';
import { formatNumber } from '@/ui/lib/format';
import { TENANTS_KEY } from '@/ui/query-keys';
import { useServices } from '@/ui/services-context';
import { CompanyFormDialog } from './company-form-dialog';

const FILTERS: readonly { value: TenantListFilter; label: string }[] = [
  { value: 'all', label: 'Todas' },
  { value: SubscriptionStatus.EXPIRING, label: 'Por vencer' },
  { value: SubscriptionStatus.GRACE, label: 'En gracia' },
  { value: SubscriptionStatus.EXPIRED, label: 'Vencidas' },
];

export function CompaniesPage() {
  const { tenants } = useServices();
  const query = useQuery({ queryKey: TENANTS_KEY, queryFn: () => tenants.list() });
  const [filter, setFilter] = useState<TenantListFilter>('all');
  const [creating, setCreating] = useState(false);

  const filters = <Segmented label="Filtrar por suscripción" options={FILTERS} value={filter} onChange={setFilter} />;

  const rows = query.data?.filter((tenant) => matchesTenantFilter(tenant, filter)) ?? [];
  return (
    <>
      <PageHeader
        title="Empresas"
        description="Clientes de la plataforma"
        actions={
          <>
            {filters}
            <Button onClick={() => setCreating(true)}>+ Nueva empresa</Button>
          </>
        }
      />
      <Card className="overflow-hidden">
        {query.isPending ? (
          <LoadingState label="Cargando empresas…" />
        ) : query.isError ? (
          <ErrorState message="No pudimos cargar las empresas" onRetry={() => void query.refetch()} />
        ) : rows.length === 0 ? (
          <EmptyState message={filter === 'all' ? 'Todavía no hay empresas' : 'Ninguna empresa en este estado'} />
        ) : (
          <Table aria-label="Empresas">
            <thead>
              <Tr>
                <Th>Empresa</Th>
                <Th>Canales</Th>
                <Th>Usuarios</Th>
                <Th>Conversaciones (30 d)</Th>
                <Th>Vencimiento</Th>
                <Th>Estado</Th>
                <Th>
                  <span className="sr-only">Acciones</span>
                </Th>
              </Tr>
            </thead>
            <tbody>
              {rows.map((tenant) => (
                <Tr key={tenant.id}>
                  <Td>
                    <Link
                      to="/companies/$tenantId"
                      params={{ tenantId: tenant.id }}
                      className="font-semibold hover:text-info hover:underline"
                    >
                      {tenant.name}
                    </Link>
                  </Td>
                  <Td className="text-muted-foreground">
                    {tenant.channels.length === 0
                      ? '—'
                      : tenant.channels.map((channel) => CHANNEL_LABEL[channel]).join(' · ')}
                  </Td>
                  <Td className="tabular-nums">{formatNumber(tenant.userCount)}</Td>
                  <Td className="tabular-nums">{formatNumber(tenant.conversationsLast30Days)}</Td>
                  <Td>
                    {tenant.subscription ? (
                      <span className="flex items-center gap-2">
                        <SubscriptionBadge status={tenant.subscription.status} />
                        <span className="tabular-nums text-muted-foreground">
                          {formatUtcDay(tenant.subscription.expiresAt)}
                        </span>
                      </span>
                    ) : (
                      <span className="text-muted-foreground">Sin suscripción</span>
                    )}
                  </Td>
                  <Td>
                    <ActiveBadge isActive={tenant.isActive} />
                  </Td>
                  <Td className="text-right">
                    <Link
                      to="/companies/$tenantId"
                      params={{ tenantId: tenant.id }}
                      aria-label={`Editar ${tenant.name}`}
                      title="Editar"
                      className="inline-grid h-8 w-8 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
                    >
                      <Pencil className="h-4 w-4" aria-hidden />
                    </Link>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      <CompanyFormDialog open={creating} onOpenChange={setCreating} />
    </>
  );
}
