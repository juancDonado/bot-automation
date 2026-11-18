import { useQuery } from '@tanstack/react-query';
import { PageHeader } from '@/ui/components/page-header';
import { ErrorState, LoadingState } from '@/ui/components/query-states';
import { Badge } from '@/ui/components/ui/badge';
import { Card } from '@/ui/components/ui/card';
import { useServices } from '@/ui/services-context';
import { useTenantId } from '@/ui/tenant';
import { ChannelCard } from './channel-card';

/** Announced, not available yet: shown so owners know it is coming. */
function ComingSoonCard({ name }: { name: string }) {
  return (
    <Card role="region" aria-label={name} className="grid content-start gap-3 p-5 opacity-80">
      <div className="flex items-center gap-3">
        <h2 className="text-base font-semibold">{name}</h2>
        <Badge tone="info">Próximamente</Badge>
      </div>
      <p className="text-sm text-muted">Vas a poder conectarlo desde acá cuando esté disponible.</p>
    </Card>
  );
}

export function ChannelsPage() {
  const tenantId = useTenantId();
  const { channels } = useServices();
  const query = useQuery({ queryKey: ['channels', tenantId], queryFn: () => channels.list(tenantId) });

  return (
    <>
      <PageHeader title="Canales" description="Conectá los canales por donde te escriben tus clientes" />
      {query.isPending ? (
        <LoadingState label="Cargando canales…" />
      ) : query.isError ? (
        <ErrorState message="No pudimos cargar los canales" onRetry={() => void query.refetch()} />
      ) : (
        <div className="grid items-start gap-4 xl:grid-cols-2">
          {query.data.map((view) => (
            // Keyed by company too: a form never carries what was typed for another one.
            <ChannelCard key={`${tenantId}-${view.channel}`} tenantId={tenantId} view={view} />
          ))}
          <ComingSoonCard name="Facebook Messenger" />
        </div>
      )}
    </>
  );
}
