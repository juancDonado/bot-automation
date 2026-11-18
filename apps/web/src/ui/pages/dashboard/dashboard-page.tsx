import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { browserTimeZone, lastDays } from '@/domain/period';
import { PageHeader } from '@/ui/components/page-header';
import { EmptyState, ErrorState, LoadingState } from '@/ui/components/query-states';
import { Button } from '@/ui/components/ui/button';
import { Card } from '@/ui/components/ui/card';
import { useServices } from '@/ui/services-context';
import { useTenantId } from '@/ui/tenant';
import { ChannelTable } from './channel-table';
import { KpiCard } from './kpi-card';
import { MessagesChart } from './messages-chart';
import { OutcomesChart } from './outcomes-chart';

const PERIODS = [7, 30, 90] as const;
type PeriodDays = (typeof PERIODS)[number];

export function DashboardPage() {
  const tenantId = useTenantId();
  const { metrics } = useServices();
  const [days, setDays] = useState<PeriodDays>(30);
  // Whole days in the zone of whoever is looking, so "today" means their today.
  const period = useMemo(() => lastDays(days, new Date(), browserTimeZone()), [days]);
  const query = useQuery({
    queryKey: ['metrics', tenantId, period.from, period.to, period.tz],
    queryFn: () => metrics.get(tenantId, period),
  });

  const periodPicker = (
    <div role="group" aria-label="Período" className="flex rounded-lg border p-0.5">
      {PERIODS.map((option) => (
        <Button
          key={option}
          size="sm"
          variant={option === days ? 'outline' : 'ghost'}
          aria-pressed={option === days}
          onClick={() => setDays(option)}
        >
          {option} días
        </Button>
      ))}
    </div>
  );

  const data = query.data;
  return (
    <>
      <PageHeader title="Dashboard" description={`Últimos ${days} días`} actions={periodPicker} />
      {query.isPending ? (
        <LoadingState label="Cargando métricas…" />
      ) : query.isError || !data ? (
        <ErrorState message="No pudimos cargar las métricas" onRetry={() => void query.refetch()} />
      ) : (
        <div className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              label="Conversaciones"
              value={data.totals.conversations}
              previous={data.previousTotals.conversations}
            />
            <KpiCard
              label="Mensajes recibidos"
              value={data.totals.inboundMessages}
              previous={data.previousTotals.inboundMessages}
            />
            <KpiCard label="Leads registrados" value={data.totals.leads} previous={data.previousTotals.leads} />
            <KpiCard label="Derivadas a humano" value={data.totals.handoffs} previous={data.previousTotals.handoffs} />
          </div>
          {data.totals.conversations === 0 && data.totals.inboundMessages === 0 ? (
            <Card>
              <EmptyState message="Todavía no hay conversaciones en este período" />
            </Card>
          ) : (
            <>
              <div className="grid gap-4 xl:grid-cols-5">
                <Card className="p-5 xl:col-span-3">
                  <h2 className="mb-4 text-sm font-medium">Mensajes por día</h2>
                  <MessagesChart days={data.messagesPerDay} />
                </Card>
                <Card className="p-5 xl:col-span-2">
                  <h2 className="mb-4 text-sm font-medium">Cómo terminan las conversaciones</h2>
                  <OutcomesChart outcomes={data.outcomes} />
                </Card>
              </div>
              <Card className="p-5">
                <h2 className="mb-2 text-sm font-medium">Por canal</h2>
                <ChannelTable channels={data.perChannel} />
              </Card>
            </>
          )}
        </div>
      )}
    </>
  );
}
