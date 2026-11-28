import { Link, useParams } from '@tanstack/react-router';
import { useIsFetching, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ConversationFilter } from '@/domain/conversation';
import { PageHeader } from '@/ui/components/page-header';
import { EmptyState } from '@/ui/components/query-states';
import { Button } from '@/ui/components/ui/button';
import { Card } from '@/ui/components/ui/card';
import { cn } from '@/ui/lib/cn';
import { useDebounced } from '@/ui/lib/use-debounced';
import { useTenantId } from '@/ui/tenant';
import { ConversationDetail } from './conversation-detail';
import { DetailsPanel, HIDE_DETAILS_ID, SHOW_DETAILS_ID } from './details-panel';
import { ConversationFilters, ConversationSearch } from './conversation-filters';
import { ConversationList } from './conversation-list';
import { InboxTabs } from './inbox-tabs';
import { useDetailsPanelOpen } from './use-details-panel';

const SEARCH_DEBOUNCE_MS = 300;

/** List on the left, the chosen conversation on the right (one at a time on small screens). */
export function ConversationsPage() {
  const { t } = useTranslation();
  const tenantId = useTenantId();
  const queryClient = useQueryClient();
  const refreshing = useIsFetching({ queryKey: ['conversations', tenantId] }) > 0;
  const { conversationId } = useParams({ strict: false });
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<ConversationFilter>({});
  const [detailsOpen, toggleDetails] = useDetailsPanelOpen();
  // The toggle clicked disappears: focus goes to the one that replaces it (never on first render).
  const focusAfterToggle = useRef<string | null>(null);
  useEffect(() => {
    const id = focusAfterToggle.current;
    focusAfterToggle.current = null;
    if (id) document.getElementById(id)?.focus();
  }, [detailsOpen]);
  const toggleDetailsByUser = () => {
    focusAfterToggle.current = detailsOpen ? SHOW_DETAILS_ID : HIDE_DETAILS_ID;
    toggleDetails();
  };
  const debouncedSearch = useDebounced(search.trim(), SEARCH_DEBOUNCE_MS);
  const effectiveFilter = useMemo<ConversationFilter>(
    () => ({ ...filter, ...(debouncedSearch && { search: debouncedSearch }) }),
    [filter, debouncedSearch],
  );

  const refresh = (
    <Button
      variant="outline"
      size="icon"
      className="h-9 w-9"
      aria-label={t('conversations.refresh')}
      title={t('conversations.refresh')}
      disabled={refreshing}
      onClick={() =>
        void queryClient
          .invalidateQueries({ queryKey: ['conversation', tenantId] })
          .then(() => queryClient.invalidateQueries({ queryKey: ['conversations', tenantId] }))
      }
    >
      <RefreshCw className={cn('h-4 w-4', refreshing && 'animate-spin')} aria-hidden />
    </Button>
  );

  return (
    // Same height rule as every screen: on desktop it fits the window and the panes take what is left.
    <div className="flex flex-col lg:h-full">
      <PageHeader title={t('conversations.title')} description={t('conversations.description')} />
      {/* Inbox views on the left, filters and refresh on the right: one row while they fit. */}
      <div className="-mt-2 mb-4 flex flex-wrap items-center justify-between gap-3">
        <InboxTabs tenantId={tenantId} filter={filter} onFilterChange={setFilter} />
        <div className="flex flex-wrap items-center gap-2">
          <ConversationFilters tenantId={tenantId} filter={filter} onFilterChange={setFilter} />
          {refresh}
        </div>
      </div>
      <div
        className={cn(
          'grid gap-3.5 lg:min-h-0 lg:flex-1 lg:grid-cols-[320px_1fr]',
          // With a chat open, wide screens also fit the details panel (folded, the chat takes its room).
          conversationId !== undefined && detailsOpen && 'xl:grid-cols-[300px_1fr_300px]',
        )}
      >
        <Card className={cn('flex flex-col overflow-hidden', conversationId !== undefined && 'hidden lg:flex')}>
          <div className="border-b p-2">
            <ConversationSearch value={search} onChange={setSearch} />
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <ConversationList tenantId={tenantId} filter={effectiveFilter} />
          </div>
        </Card>
        <Card
          className={cn(
            'flex min-h-[50vh] flex-col overflow-hidden lg:min-h-0',
            conversationId === undefined && 'hidden lg:flex',
          )}
        >
          {conversationId === undefined ? (
            <div className="grid flex-1 place-items-center">
              <EmptyState message={t('conversations.pickOne')} />
            </div>
          ) : (
            <>
              <Link
                to="/t/$tenantId/conversations"
                params={{ tenantId }}
                className="flex items-center gap-1.5 border-b px-4 py-2 text-xs text-info lg:hidden"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
                {t('conversations.backToList')}
              </Link>
              <ConversationDetail
                key={conversationId}
                tenantId={tenantId}
                conversationId={conversationId}
                detailsOpen={detailsOpen}
                onShowDetails={toggleDetailsByUser}
              />
            </>
          )}
        </Card>
        {conversationId === undefined || !detailsOpen ? null : (
          <Card className="hidden overflow-y-auto xl:block">
            <DetailsPanel
              key={conversationId}
              tenantId={tenantId}
              conversationId={conversationId}
              onHide={toggleDetailsByUser}
            />
          </Card>
        )}
      </div>
    </div>
  );
}
