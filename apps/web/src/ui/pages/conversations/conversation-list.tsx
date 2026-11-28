import { useInfiniteQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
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
import { TagChip } from '@/ui/components/tag-chip';

interface ConversationListProps {
  tenantId: string;
  filter: ConversationFilter;
}

export function ConversationList({ tenantId, filter }: ConversationListProps) {
  const { t } = useTranslation();
  const { conversations } = useServices();
  // The key carries the company: another company never reuses this cache.
  const query = useInfiniteQuery({
    queryKey: ['conversations', tenantId, filter],
    queryFn: ({ pageParam }) => conversations.list(tenantId, filter, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    ...LIVE_LIST,
  });

  if (query.isPending) return <LoadingState label={t('conversations.list.loading')} />;
  if (query.isError) {
    return <ErrorState message={t('conversations.list.failed')} onRetry={() => void query.refetch()} />;
  }
  const items = query.data.pages.flatMap((page) => page.items);
  if (items.length === 0) return <EmptyState message={t('conversations.list.empty')} />;

  return (
    <>
      <ul aria-label={t('conversations.list.label')} className="space-y-0.5 p-2">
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
                    {item.lastMessagePreview ?? t('conversations.list.noMessages')}
                  </span>
                  <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                      <ChannelIcon channel={item.channel} size="xs" />
                      {CHANNEL_LABEL[item.channel]}
                    </span>
                    {item.hasLead ? <Badge tone="accent">{t('conversations.list.lead')}</Badge> : null}
                    {item.tags.slice(0, 2).map((tag) => (
                      <TagChip key={tag.id} name={tag.name} color={tag.color} byBot={tag.byBot} />
                    ))}
                    {item.tags.length > 2 ? (
                      <span className="text-xs text-muted-foreground">+{item.tags.length - 2}</span>
                    ) : null}
                    {item.assignee ? (
                      <Badge tone="neutral">{item.assignee.name}</Badge>
                    ) : item.status === ConversationStatus.WAITING_HUMAN ? (
                      <Badge tone="warn">{t('conversations.list.unassigned')}</Badge>
                    ) : item.hasHandoff ? (
                      <Badge tone="neutral">{t('conversations.list.handedOff')}</Badge>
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
            {query.isFetchingNextPage ? t('common.loading') : t('conversations.list.loadMore')}
          </Button>
        </div>
      ) : null}
    </>
  );
}
