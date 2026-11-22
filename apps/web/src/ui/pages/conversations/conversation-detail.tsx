import { useQuery } from '@tanstack/react-query';
import { ApiError } from '@/application/errors';
import { CHANNEL_LABEL } from '@/domain/channel';
import { contactName, CONVERSATION_STATUS_LABEL } from '@/domain/conversation';
import { EmptyState, ErrorState, LoadingState } from '@/ui/components/query-states';
import { Badge } from '@/ui/components/ui/badge';
import { useServices } from '@/ui/services-context';
import { LIVE } from './live';
import { TimelineEntry } from './timeline-item';

export function ConversationDetail({ tenantId, conversationId }: { tenantId: string; conversationId: string }) {
  const { conversations } = useServices();
  const query = useQuery({
    queryKey: ['conversation', tenantId, conversationId],
    queryFn: () => conversations.detail(tenantId, conversationId),
    ...LIVE,
  });

  if (query.isPending) return <LoadingState label="Cargando conversación…" />;
  if (query.isError) {
    return query.error instanceof ApiError && query.error.status === 404 ? (
      <EmptyState message="No encontramos esa conversación" />
    ) : (
      <ErrorState message="No pudimos cargar la conversación" onRetry={() => void query.refetch()} />
    );
  }
  const { conversation, timeline } = query.data;
  const name = contactName(conversation.contact);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b px-[18px] py-3.5">
        <div>
          <h2 className="text-[15px] font-semibold">{name}</h2>
          <p className="text-xs text-muted-foreground">
            {conversation.contact.externalId} · {CHANNEL_LABEL[conversation.channel]}
          </p>
        </div>
        <Badge tone="accent">{CONVERSATION_STATUS_LABEL[conversation.status]}</Badge>
      </header>
      {timeline.length === 0 ? (
        <EmptyState message="Esta conversación todavía no tiene mensajes" />
      ) : (
        <ol role="log" aria-label={`Conversación con ${name}`} className="flex-1 space-y-2.5 overflow-y-auto p-[18px]">
          {timeline.map((item, index) => (
            <TimelineEntry key={item.kind === 'message' ? item.id : `${item.kind}-${index}`} item={item} />
          ))}
        </ol>
      )}
    </div>
  );
}
