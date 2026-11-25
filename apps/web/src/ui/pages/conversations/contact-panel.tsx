import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { IdCard, PanelRightClose } from 'lucide-react';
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
  const { t } = useTranslation();
  const lead = profile.latestLead;
  return (
    <div className="space-y-4 text-sm">
      <div>
        <p className="text-[15px] font-semibold">{contactName(profile.contact)}</p>
        <dl className="mt-1 divide-y">
          <Row
            label={
              profile.channel === Channel.WHATSAPP ? t('conversations.contact.phone') : t('conversations.contact.id')
            }
            value={profile.contact.externalId}
          />
          <Row label={t('conversations.contact.channel')} value={CHANNEL_LABEL[profile.channel]} />
          <Row label={t('conversations.contact.firstContact')} value={formatDateTime(profile.firstContactAt)} />
          <Row label={t('conversations.contact.inbound')} value={formatNumber(profile.inboundMessages)} />
          <Row label={t('conversations.contact.leads')} value={formatNumber(profile.leads)} />
        </dl>
      </div>
      <section aria-label={t('conversations.contact.lastLead')}>
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {t('conversations.contact.lastLead')}
        </h3>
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
          <p className="mt-1 text-muted-foreground">{t('conversations.contact.noLead')}</p>
        )}
      </section>
    </div>
  );
}

function ContactBody({ tenantId, conversationId }: { tenantId: string; conversationId: string }) {
  const { t } = useTranslation();
  const query = useContactProfile(tenantId, conversationId);
  if (query.isPending) return <LoadingState label={t('conversations.contact.loading')} />;
  if (query.isError)
    return <ErrorState message={t('conversations.contact.failed')} onRetry={() => void query.refetch()} />;
  return <ContactDetails profile={query.data} />;
}

interface ContactPanelProps {
  tenantId: string;
  conversationId: string;
  open: boolean;
  onToggle: () => void;
}

/** Column next to the chat on wide screens (from 1280 px); folds into a thin rail. */
export function ContactPanel({ tenantId, conversationId, open, onToggle }: ContactPanelProps) {
  const { t } = useTranslation();
  if (!open) {
    return (
      <div className="flex justify-center py-3">
        <button
          type="button"
          aria-label={t('conversations.contact.show')}
          title={t('conversations.contact.show')}
          className="rounded-md p-2 text-muted-foreground hover:bg-accent hover:text-foreground"
          onClick={onToggle}
        >
          <IdCard className="h-4 w-4" aria-hidden />
        </button>
      </div>
    );
  }
  return (
    <aside aria-label={t('conversations.contact.panel')} className="p-[18px] pt-3">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {t('conversations.contact.title')}
        </h2>
        <button
          type="button"
          aria-label={t('conversations.contact.hide')}
          title={t('conversations.contact.hide')}
          className="rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"
          onClick={onToggle}
        >
          <PanelRightClose className="h-4 w-4" aria-hidden />
        </button>
      </div>
      <ContactBody tenantId={tenantId} conversationId={conversationId} />
    </aside>
  );
}

/** Below 1280 px the panel does not fit: the chat header opens the same data in a dialog. */
export function ContactButton({ tenantId, conversationId }: { tenantId: string; conversationId: string }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" variant="outline" className="xl:hidden" onClick={() => setOpen(true)}>
        <IdCard className="h-3.5 w-3.5" aria-hidden />
        {t('conversations.contact.title')}
      </Button>
      <Dialog open={open} onOpenChange={setOpen} title={t('conversations.contact.title')} className="max-w-sm">
        {open ? <ContactBody tenantId={tenantId} conversationId={conversationId} /> : null}
      </Dialog>
    </>
  );
}
