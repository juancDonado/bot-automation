import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { IdCard } from 'lucide-react';
import { Channel, CHANNEL_LABEL } from '@/domain/channel';
import { contactName, type ContactProfile } from '@/domain/conversation';
import { ErrorState, LoadingState } from '@/ui/components/query-states';
import { Button } from '@/ui/components/ui/button';
import { Dialog } from '@/ui/components/ui/dialog';
import { formatDateTime, formatNumber } from '@/ui/lib/format';
import { useServices } from '@/ui/services-context';

/** Slower than the chat: these numbers change only when the customer writes or a lead is captured. */
const LIVE_CONTACT = { refetchInterval: 30_000, refetchOnWindowFocus: true } as const;

function useContactProfile(tenantId: string, conversationId: string) {
  const { conversations } = useServices();
  return useQuery({
    queryKey: ['conversation-contact', tenantId, conversationId],
    queryFn: () => conversations.contact(tenantId, conversationId),
    ...LIVE_CONTACT,
  });
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1.5">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="break-all text-right font-medium">{value}</dd>
    </div>
  );
}

function ContactDetails({ profile }: { profile: ContactProfile }) {
  const lead = profile.latestLead;
  return (
    <div className="space-y-4 text-sm">
      <div>
        <p className="text-[15px] font-semibold">{contactName(profile.contact)}</p>
        <dl className="mt-1 divide-y">
          <Row label={profile.channel === Channel.WHATSAPP ? 'Teléfono' : 'ID'} value={profile.contact.externalId} />
          <Row label="Canal" value={CHANNEL_LABEL[profile.channel]} />
          <Row label="Primer contacto" value={formatDateTime(profile.firstContactAt)} />
          <Row label="Mensajes del cliente" value={formatNumber(profile.inboundMessages)} />
          <Row label="Leads" value={formatNumber(profile.leads)} />
        </dl>
      </div>
      <section aria-label="Último lead">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Último lead</h3>
        {lead ? (
          <>
            <dl className="mt-1 divide-y">
              {Object.entries(lead.fields).map(([label, value]) => (
                <Row key={label} label={label} value={value} />
              ))}
            </dl>
            <p className="mt-1 text-xs text-muted-foreground">
              {lead.toolName} · {formatDateTime(lead.at)}
            </p>
          </>
        ) : (
          <p className="mt-1 text-muted-foreground">El bot todavía no registró datos de este cliente.</p>
        )}
      </section>
    </div>
  );
}

function ContactBody({ tenantId, conversationId }: { tenantId: string; conversationId: string }) {
  const query = useContactProfile(tenantId, conversationId);
  if (query.isPending) return <LoadingState label="Cargando contacto…" />;
  if (query.isError) return <ErrorState message="No pudimos cargar el contacto" onRetry={() => void query.refetch()} />;
  return <ContactDetails profile={query.data} />;
}

/** Column next to the chat on wide screens (from 1280 px). */
export function ContactPanel({ tenantId, conversationId }: { tenantId: string; conversationId: string }) {
  return (
    <aside aria-label="Datos del contacto" className="p-[18px]">
      <ContactBody tenantId={tenantId} conversationId={conversationId} />
    </aside>
  );
}

/** Below 1280 px the panel does not fit: the chat header opens the same data in a dialog. */
export function ContactButton({ tenantId, conversationId }: { tenantId: string; conversationId: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" variant="outline" className="xl:hidden" onClick={() => setOpen(true)}>
        <IdCard className="h-3.5 w-3.5" aria-hidden />
        Contacto
      </Button>
      <Dialog open={open} onOpenChange={setOpen} title="Contacto" className="max-w-sm">
        {open ? <ContactBody tenantId={tenantId} conversationId={conversationId} /> : null}
      </Dialog>
    </>
  );
}
