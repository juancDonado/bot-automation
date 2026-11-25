import { Link, useParams } from '@tanstack/react-router';
import { useIsFetching, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ConversationFilter } from '@/domain/conversation';
import { PageHeader } from '@/ui/components/page-header';
import { EmptyState } from '@/ui/components/query-states';
import { Button } from '@/ui/components/ui/button';
import { Card } from '@/ui/components/ui/card';
import { cn } from '@/ui/lib/cn';
import { useDebounced } from '@/ui/lib/use-debounced';
import { useTenantId } from '@/ui/tenant';
import { ContactPanel } from './contact-panel';
import { ConversationDetail } from './conversation-detail';
import { ConversationFilters } from './conversation-filters';
import { ConversationList } from './conversation-list';
import { InboxTabs } from './inbox-tabs';
import { useContactPanelOpen } from './use-contact-panel';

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
  const [contactOpen, toggleContact] = useContactPanelOpen();
  const debouncedSearch = useDebounced(search.trim(), SEARCH_DEBOUNCE_MS);
  const effectiveFilter = useMemo<ConversationFilter>(
    () => ({ ...filter, ...(debouncedSearch && { search: debouncedSearch }) }),
    [filter, debouncedSearch],
  );

  const refresh = (
    <Button
      variant="outline"
      disabled={refreshing}
      onClick={() =>
        void queryClient
          .invalidateQueries({ queryKey: ['conversation', tenantId] })
          .then(() => queryClient.invalidateQueries({ queryKey: ['conversations', tenantId] }))
      }
    >
      <RefreshCw className="h-3.5 w-3.5" aria-hidden />
      {t('conversations.refresh')}
    </Button>
  );

  return (
    // Same height rule as every screen: on desktop it fits the window and the panes take what is left.
    <div className="flex flex-col lg:h-full">
      <PageHeader
        title={t('conversations.title')}
        description={t('conversations.description')}
        actions={
          <>
            <ConversationFilters
              search={search}
              onSearchChange={setSearch}
              filter={filter}
              onFilterChange={setFilter}
            />
            {refresh}
          </>
        }
      />
      <div className="mb-4">
        <InboxTabs tenantId={tenantId} filter={filter} onFilterChange={setFilter} />
      </div>
      <div
        className={cn(
          'grid gap-3.5 lg:min-h-0 lg:flex-1 lg:grid-cols-[320px_1fr]',
          // With a chat open, wide screens also fit the contact panel.
          conversationId !== undefined &&
            (contactOpen ? 'xl:grid-cols-[300px_1fr_260px]' : 'xl:grid-cols-[300px_1fr_48px]'),
        )}
      >
        <Card className={cn('overflow-y-auto', conversationId !== undefined && 'hidden lg:block')}>
          <ConversationList tenantId={tenantId} filter={effectiveFilter} />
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
              <ConversationDetail key={conversationId} tenantId={tenantId} conversationId={conversationId} />
            </>
          )}
        </Card>
        {conversationId === undefined ? null : (
          <Card className="hidden overflow-y-auto xl:block">
            <ContactPanel
              key={conversationId}
              tenantId={tenantId}
              conversationId={conversationId}
              open={contactOpen}
              onToggle={toggleContact}
            />
          </Card>
        )}
      </div>
    </div>
  );
}
