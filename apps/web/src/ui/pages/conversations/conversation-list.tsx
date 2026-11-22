import { useInfiniteQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { CHANNEL_LABEL } from '@/domain/channel';
import { contactName, ConversationStatus, type ConversationFilter } from '@/domain/conversation';
import { Avatar } from '@/ui/components/avatar';
import { EmptyState, ErrorState, LoadingState } from '@/ui/components/query-states';
import { Badge } from '@/ui/components/ui/badge';
import { Button } from '@/ui/components/ui/button';
import { formatDateTime } from '@/ui/lib/format';
import { ChannelIcon } from '../channels/channel-icon';
import { useServices } from '@/ui/services-context';
import { LIVE_LIST } from './live';

interface ConversationListProps {
  tenantId: string;
  filter: ConversationFilter;
}

export function ConversationList({ tenantId, filter }: ConversationListProps) {
  const { conversations } = useServices();
  // The key carries the company: another company never reuses this cache.
  const query = useInfiniteQuery({
    queryKey: ['conversations', tenantId, filter],
    queryFn: ({ pageParam }) => conversations.list(tenantId, filter, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    ...LIVE_LIST,
  });

  if (query.isPending) return <LoadingState label="Cargando conversaciones…" />;
  if (query.isError) {
    return <ErrorState message="No pudimos cargar las conversaciones" onRetry={() => void query.refetch()} />;
  }
  const items = query.data.pages.flatMap((page) => page.items);
  if (items.length === 0) return <EmptyState message="No hay conversaciones que coincidan" />;

  return (
    <>
      <ul aria-label="Conversaciones" className="space-y-0.5 p-2">
        {items.map((item) => {
          const name = contactName(item.contact);
          return (
            <li key={item.id}>
              <Link
                to="/t/$tenantId/conversations/$conversationId"
                params={{ tenantId, conversationId: item.id }}
                className="flex gap-2.5 rounded-md p-3 transition-colors hover:bg-muted"
                activeProps={{ className: 'bg-accent' }}
              >
                <Avatar name={name} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate text-sm font-semibold">{name}</span>
                    <span className="ml-auto shrink-0 text-xs text-muted-foreground">
                      {formatDateTime(item.lastMessageAt)}
                    </span>
                  </span>
                  <span className="mt-0.5 block truncate text-[13px] text-muted-foreground">
                    {item.lastMessagePreview ?? 'Sin mensajes'}
                  </span>
                  <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                      <ChannelIcon channel={item.channel} size="xs" />
                      {CHANNEL_LABEL[item.channel]}
                    </span>
                    {item.hasLead ? <Badge tone="accent">Lead</Badge> : null}
                    {item.assignee ? (
                      <Badge tone="neutral">{item.assignee.name}</Badge>
                    ) : item.status === ConversationStatus.WAITING_HUMAN ? (
                      <Badge tone="warn">Sin asignar</Badge>
                    ) : item.hasHandoff ? (
                      <Badge tone="neutral">Derivada</Badge>
                    ) : null}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      {query.hasNextPage ? (
        <div className="p-3 text-center">
          <Button
            variant="outline"
            size="sm"
            disabled={query.isFetchingNextPage}
            onClick={() => void query.fetchNextPage()}
          >
            {query.isFetchingNextPage ? 'Cargando…' : 'Cargar más'}
          </Button>
        </div>
      ) : null}
    </>
  );
}
