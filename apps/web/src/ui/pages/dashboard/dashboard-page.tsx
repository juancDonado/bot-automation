import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { can } from '@/domain/permissions';
import { browserTimeZone, lastDays } from '@/domain/period';
import { PageHeader } from '@/ui/components/page-header';
import { Segmented } from '@/ui/components/segmented';
import { EmptyState, ErrorState, LoadingState } from '@/ui/components/query-states';
import { Card } from '@/ui/components/ui/card';
import { useServices } from '@/ui/services-context';
import { useSession } from '@/ui/session';
import { useTenantId } from '@/ui/tenant';
import { AiEngineWarning } from './ai-engine-warning';
import { ChannelTable } from './channel-table';
import { KpiCard } from './kpi-card';
import { MessagesChart } from './messages-chart';
import { OutcomesChart } from './outcomes-chart';

const PERIODS = [
  { value: 7, label: '7 días' },
  { value: 30, label: '30 días' },
  { value: 90, label: '90 días' },
] as const;
type PeriodDays = (typeof PERIODS)[number]['value'];

export function DashboardPage() {
  const tenantId = useTenantId();
  const canManageBot = can(useSession(), 'bot.manage');
  const { metrics } = useServices();
  const [days, setDays] = useState<PeriodDays>(30);
  // Whole days in the zone of whoever is looking, so "today" means their today.
  const period = useMemo(() => lastDays(days, new Date(), browserTimeZone()), [days]);
  const query = useQuery({
    queryKey: ['metrics', tenantId, period.from, period.to, period.tz],
    queryFn: () => metrics.get(tenantId, period),
  });

  const periodPicker = <Segmented label="Período" options={PERIODS} value={days} onChange={setDays} />;

  const data = query.data;
  return (
    // On desktop the dashboard fits the window: the daily chart takes whatever height is left.
    <div className="flex flex-col lg:h-[calc(100dvh-4rem)]">
      <PageHeader title="Dashboard" description={`Últimos ${days} días`} actions={periodPicker} />
      {canManageBot ? (
        <div className="mb-4">
          <AiEngineWarning tenantId={tenantId} />
        </div>
      ) : null}
      {query.isPending ? (
        <LoadingState label="Cargando métricas…" />
      ) : query.isError || !data ? (
        <ErrorState message="No pudimos cargar las métricas" onRetry={() => void query.refetch()} />
      ) : (
        <div className="flex min-h-0 flex-1 flex-col gap-4">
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
            <KpiCard
              label="Derivadas a humano"
              value={data.totals.handoffs}
              previous={data.previousTotals.handoffs}
              higherIsBetter={false}
            />
          </div>
          {data.totals.conversations === 0 && data.totals.inboundMessages === 0 ? (
            <Card>
              <EmptyState message="Todavía no hay conversaciones en este período" />
            </Card>
          ) : (
            <>
              <div className="grid min-h-0 flex-1 gap-4 lg:min-h-[260px] lg:grid-cols-[2fr_1fr]">
                <Card className="flex min-h-0 flex-col p-6">
                  <MessagesChart days={data.messagesPerDay} />
                </Card>
                <Card className="min-h-0 overflow-y-auto p-6">
                  <OutcomesChart outcomes={data.outcomes} />
                </Card>
              </div>
              <Card className="shrink-0 p-6">
                <h2 className="mb-3 text-base font-semibold">Por canal</h2>
                <div className="overflow-y-auto lg:max-h-40">
                  <ChannelTable channels={data.perChannel} />
                </div>
              </Card>
            </>
          )}
        </div>
      )}
    </div>
  );
}
