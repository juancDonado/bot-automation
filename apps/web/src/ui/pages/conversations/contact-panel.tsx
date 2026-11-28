import { useQuery } from '@tanstack/react-query';
import { ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { contactName } from '@/domain/conversation';
import { ErrorState } from '@/ui/components/query-states';
import { formatDate, formatDateTime } from '@/ui/lib/format';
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

interface ContactProps {
  tenantId: string;
  conversationId: string;
}

/** Who the customer is, in two lines: name, and since when and how much they wrote (phone and channel are in the chat header). */
export function ContactHeader({ tenantId, conversationId }: ContactProps) {
  const { t } = useTranslation();
  const query = useContactProfile(tenantId, conversationId);
  if (query.isError) {
    return <ErrorState message={t('conversations.contact.failed')} onRetry={() => void query.refetch()} />;
  }
  if (!query.isSuccess) {
    return <p className="text-muted-foreground">{t('conversations.contact.loading')}</p>;
  }
  const profile = query.data;
  const facts = [
    t('conversations.contact.since', { date: formatDate(profile.firstContactAt) }),
    t('conversations.contact.messages', { count: profile.inboundMessages }),
    ...(profile.leads > 0 ? [t('conversations.contact.leadCount', { count: profile.leads })] : []),
  ];
  return (
    <div>
      <p className="text-[15px] font-semibold">{contactName(profile.contact)}</p>
      <p className="text-xs text-muted-foreground">{facts.join(' · ')}</p>
    </div>
  );
}

/** What the bot captured last, folded: something to look up, not to read every time. */
export function LeadDetails({ tenantId, conversationId }: ContactProps) {
  const { t } = useTranslation();
  const query = useContactProfile(tenantId, conversationId);
  const lead = query.data?.latestLead;
  if (!lead) return null;
  const fields = Object.entries(lead.fields);
  return (
    <details className="group">
      <summary className="flex cursor-pointer list-none items-center gap-1.5 font-semibold [&::-webkit-details-marker]:hidden">
        <ChevronRight className="h-4 w-4 transition-transform group-open:rotate-90" aria-hidden />
        {t('conversations.contact.leadData', { count: fields.length })}
      </summary>
      <dl className="mt-1 divide-y">
        {fields.map(([label, value]) => (
          <div key={label} className="flex items-baseline justify-between gap-3 py-1.5">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="break-all text-right font-medium">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-1 text-xs text-muted-foreground">
        {lead.toolName} · {formatDateTime(lead.at)}
      </p>
    </details>
  );
}
