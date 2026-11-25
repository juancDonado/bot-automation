import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/ui/components/page-header';
import { ErrorState, LoadingState } from '@/ui/components/query-states';
import { Badge } from '@/ui/components/ui/badge';
import { Card } from '@/ui/components/ui/card';
import { useServices } from '@/ui/services-context';
import { useTenantId } from '@/ui/tenant';
import { ChannelCard } from './channel-card';
import { ChannelIcon } from './channel-icon';

/** Announced, not available yet: shown so owners know it is coming. */
function ComingSoonCard({ name }: { name: string }) {
  const { t } = useTranslation();
  return (
    <Card role="region" aria-label={name} className="grid content-start gap-3 p-5 opacity-60">
      <div className="flex items-center gap-2">
        <ChannelIcon channel="MESSENGER" />
        <h2 className="text-base font-semibold">{name}</h2>
        <Badge className="ml-auto">{t('channels.comingSoon')}</Badge>
      </div>
      <p className="text-xs text-muted-foreground">{t('channels.messengerHint')}</p>
    </Card>
  );
}

export function ChannelsPage() {
  const { t } = useTranslation();
  const tenantId = useTenantId();
  const { channels } = useServices();
  const query = useQuery({ queryKey: ['channels', tenantId], queryFn: () => channels.list(tenantId) });

  return (
    // On desktop the screen fits the window: a long form scrolls inside its card.
    <div className="flex flex-col xl:h-full">
      <PageHeader title={t('channels.title')} description={t('channels.description')} />
      {query.isPending ? (
        <LoadingState label={t('channels.loading')} />
      ) : query.isError ? (
        <ErrorState message={t('channels.failed')} onRetry={() => void query.refetch()} />
      ) : (
        <div className="grid min-h-0 flex-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {query.data.map((view) => (
            // Keyed by company too: a form never carries what was typed for another one.
            <ChannelCard key={`${tenantId}-${view.channel}`} tenantId={tenantId} view={view} />
          ))}
          <ComingSoonCard name="Facebook Messenger" />
        </div>
      )}
    </div>
  );
}
