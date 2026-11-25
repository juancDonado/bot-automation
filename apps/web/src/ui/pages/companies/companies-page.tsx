import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Pencil } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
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

const FILTERS = ['all', SubscriptionStatus.EXPIRING, SubscriptionStatus.GRACE, SubscriptionStatus.EXPIRED] as const;

export function CompaniesPage() {
  const { t } = useTranslation();
  const { tenants } = useServices();
  const query = useQuery({ queryKey: TENANTS_KEY, queryFn: () => tenants.list() });
  const [filter, setFilter] = useState<TenantListFilter>('all');
  const [creating, setCreating] = useState(false);

  const filters = (
    <Segmented
      label={t('companies.filterLabel')}
      options={FILTERS.map((value) => ({ value, label: t(`companies.filters.${value}`) }))}
      value={filter}
      onChange={setFilter}
    />
  );

  const rows = query.data?.filter((tenant) => matchesTenantFilter(tenant, filter)) ?? [];
  return (
    <>
      <PageHeader
        title={t('companies.title')}
        description={t('companies.description')}
        actions={
          <>
            {filters}
            <Button onClick={() => setCreating(true)}>{t('companies.new')}</Button>
          </>
        }
      />
      <Card className="overflow-hidden">
        {query.isPending ? (
          <LoadingState label={t('companies.loading')} />
        ) : query.isError ? (
          <ErrorState message={t('companies.failed')} onRetry={() => void query.refetch()} />
        ) : rows.length === 0 ? (
          <EmptyState message={filter === 'all' ? t('companies.empty') : t('companies.emptyFiltered')} />
        ) : (
          <Table aria-label={t('companies.title')}>
            <thead>
              <Tr>
                <Th>{t('companies.colCompany')}</Th>
                <Th>{t('companies.colChannels')}</Th>
                <Th>{t('companies.colUsers')}</Th>
                <Th>{t('companies.colConversations')}</Th>
                <Th>{t('companies.colExpiry')}</Th>
                <Th>{t('companies.colStatus')}</Th>
                <Th>
                  <span className="sr-only">{t('users.colActions')}</span>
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
                      <span className="text-muted-foreground">{t('companies.noSubscription')}</span>
                    )}
                  </Td>
                  <Td>
                    <ActiveBadge isActive={tenant.isActive} />
                  </Td>
                  <Td className="text-right">
                    <Link
                      to="/companies/$tenantId"
                      params={{ tenantId: tenant.id }}
                      aria-label={t('companies.editCompany', { name: tenant.name })}
                      title={t('common.edit')}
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
