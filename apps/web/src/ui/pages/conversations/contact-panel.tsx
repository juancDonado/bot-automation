import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Channel, CHANNEL_LABEL } from '@/domain/channel';
import { contactName } from '@/domain/conversation';
import { ErrorState, LoadingState } from '@/ui/components/query-states';
import { formatDateTime, formatNumber } from '@/ui/lib/format';
import { useServices } from '@/ui/services-context';
import { PanelSection } from './panel-section';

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

interface ContactSectionProps {
  tenantId: string;
  conversationId: string;
}

/** Who the customer is: channel id, first contact and how much they wrote. */
export function ContactSection({ tenantId, conversationId }: ContactSectionProps) {
  const { t } = useTranslation();
  const query = useContactProfile(tenantId, conversationId);
  return (
    <PanelSection title={t('conversations.contact.title')}>
      {query.isPending ? (
        <LoadingState label={t('conversations.contact.loading')} />
      ) : query.isError ? (
        <ErrorState message={t('conversations.contact.failed')} onRetry={() => void query.refetch()} />
      ) : (
        <>
          <p className="text-[15px] font-semibold">{contactName(query.data.contact)}</p>
          <dl className="mt-1 divide-y">
            <Row
              label={
                query.data.channel === Channel.WHATSAPP
                  ? t('conversations.contact.phone')
                  : t('conversations.contact.id')
              }
              value={query.data.contact.externalId}
            />
            <Row label={t('conversations.contact.channel')} value={CHANNEL_LABEL[query.data.channel]} />
            <Row label={t('conversations.contact.firstContact')} value={formatDateTime(query.data.firstContactAt)} />
            <Row label={t('conversations.contact.inbound')} value={formatNumber(query.data.inboundMessages)} />
            <Row label={t('conversations.contact.leads')} value={formatNumber(query.data.leads)} />
          </dl>
        </>
      )}
    </PanelSection>
  );
}

/** The data the bot captured last for this customer; waits for the contact section to load. */
export function LastLeadSection({ tenantId, conversationId }: ContactSectionProps) {
  const { t } = useTranslation();
  const query = useContactProfile(tenantId, conversationId);
  if (!query.isSuccess) return null;
  const lead = query.data.latestLead;
  return (
    <PanelSection title={t('conversations.contact.lastLead')}>
      {lead ? (
        <>
          <dl className="divide-y">
            {Object.entries(lead.fields).map(([label, value]) => (
              <Row key={label} label={label} value={value} />
            ))}
          </dl>
          <p className="mt-1 text-xs text-muted-foreground">
            {lead.toolName} · {formatDateTime(lead.at)}
          </p>
        </>
      ) : (
        <p className="text-muted-foreground">{t('conversations.contact.noLead')}</p>
      )}
    </PanelSection>
  );
}
