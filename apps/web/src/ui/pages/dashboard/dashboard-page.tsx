import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { useMemo, useState } from 'react';
import { can } from '@/domain/permissions';
import { browserTimeZone, lastDays } from '@/domain/period';
import { PageHeader } from '@/ui/components/page-header';
import { Segmented } from '@/ui/components/segmented';
import { EmptyState, ErrorState, LoadingState } from '@/ui/components/query-states';
import { Card } from '@/ui/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/ui/components/ui/tabs';
import { useServices } from '@/ui/services-context';
import { useSession } from '@/ui/session';
import { useTenantId } from '@/ui/tenant';
import { AiEngineWarning } from './ai-engine-warning';
import { ChannelTable } from './channel-table';
import { type DashboardTab, isDashboardTab } from './dashboard-tabs';
import { KpiCard } from './kpi-card';
import { MessagesChart } from './messages-chart';
import { OutcomesChart } from './outcomes-chart';
import { SalesTab } from './sales-tab';

const PERIODS = [7, 30, 90] as const;
type PeriodDays = (typeof PERIODS)[number];

export function DashboardPage() {
  const { t } = useTranslation();
  const tenantId = useTenantId();
  const canManageBot = can(useSession(), 'bot.manage');
  const { metrics } = useServices();
  const [days, setDays] = useState<PeriodDays>(30);
  const search: { tab?: unknown } = useSearch({ strict: false });
  const tab: DashboardTab = isDashboardTab(search.tab) ? search.tab : 'service';
  const navigate = useNavigate();
  const openTab = (value: string) => {
    const next = isDashboardTab(value) && value !== 'service' ? value : undefined;
    void navigate({
      to: '/t/$tenantId/dashboard',
      params: { tenantId },
      search: next ? { tab: next } : {},
      replace: true,
    });
  };
  // Whole days in the zone of whoever is looking, so "today" means their today.
  const period = useMemo(() => lastDays(days, new Date(), browserTimeZone()), [days]);
  const query = useQuery({
    queryKey: ['metrics', tenantId, period.from, period.to, period.tz],
    queryFn: () => metrics.get(tenantId, period),
  });

  const periodPicker = (
    <Segmented
      label={t('dashboard.period')}
      options={PERIODS.map((value) => ({ value, label: t('dashboard.days', { count: value }) }))}
      value={days}
      onChange={setDays}
    />
  );

  const data = query.data;
  return (
    // On desktop the dashboard fits the window: the daily chart takes whatever height is left.
    <div className="flex flex-col lg:h-full">
      <PageHeader
        title={t('dashboard.title')}
        description={t('dashboard.lastDays', { count: days })}
        actions={periodPicker}
      />
      {canManageBot ? (
        <div className="mb-4">
          <AiEngineWarning tenantId={tenantId} />
        </div>
      ) : null}
      {query.isPending ? (
        <LoadingState label={t('dashboard.loading')} />
      ) : query.isError || !data ? (
        <ErrorState message={t('dashboard.failed')} onRetry={() => void query.refetch()} />
      ) : (
        <Tabs value={tab} onValueChange={openTab} className="flex min-h-0 flex-1 flex-col gap-4">
          <TabsList aria-label={t('dashboard.tabs.label')} className="self-start">
            <TabsTrigger value="service">{t('dashboard.tabs.service')}</TabsTrigger>
            <TabsTrigger value="sales">{t('dashboard.tabs.sales')}</TabsTrigger>
          </TabsList>
          <TabsContent value="service" className="flex min-h-0 flex-1 flex-col">
            <div className="flex min-h-0 flex-1 flex-col gap-4">
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <KpiCard
                  label={t('dashboard.conversations')}
                  value={data.totals.conversations}
                  previous={data.previousTotals.conversations}
                />
                <KpiCard
                  label={t('dashboard.inbound')}
                  value={data.totals.inboundMessages}
                  previous={data.previousTotals.inboundMessages}
                />
                <KpiCard label={t('dashboard.leads')} value={data.totals.leads} previous={data.previousTotals.leads} />
                <KpiCard
                  label={t('dashboard.handoffs')}
                  value={data.totals.handoffs}
                  previous={data.previousTotals.handoffs}
                  higherIsBetter={false}
                />
              </div>
              {data.totals.conversations === 0 && data.totals.inboundMessages === 0 ? (
                <Card>
                  <EmptyState message={t('dashboard.empty')} />
                </Card>
              ) : (
                <>
                  <div className="grid min-h-0 flex-1 gap-4 lg:min-h-[220px] lg:grid-cols-[2fr_1fr]">
                    <Card className="flex min-h-0 flex-col p-6">
                      <MessagesChart days={data.messagesPerDay} />
                    </Card>
                    <Card className="min-h-0 overflow-y-auto p-5">
                      <OutcomesChart outcomes={data.outcomes} />
                    </Card>
                  </div>
                  <Card className="shrink-0 p-6">
                    <h2 className="mb-3 text-base font-semibold">{t('dashboard.byChannel')}</h2>
                    <div className="overflow-y-auto lg:max-h-40">
                      <ChannelTable channels={data.perChannel} />
                    </div>
                  </Card>
                </>
              )}
            </div>
          </TabsContent>
          <TabsContent value="sales" className="flex min-h-0 flex-1 flex-col">
            <SalesTab pipeline={data.pipeline} />
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
