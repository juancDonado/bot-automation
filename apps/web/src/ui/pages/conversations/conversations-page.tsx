import { Link, useParams } from '@tanstack/react-router';
import { useIsFetching, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Eye, RefreshCw } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { ConversationFilter } from '@/domain/conversation';
import { PageHeader } from '@/ui/components/page-header';
import { EmptyState } from '@/ui/components/query-states';
import { Button } from '@/ui/components/ui/button';
import { Card } from '@/ui/components/ui/card';
import { cn } from '@/ui/lib/cn';
import { useDebounced } from '@/ui/lib/use-debounced';
import { useTenantId } from '@/ui/tenant';
import { ConversationDetail } from './conversation-detail';
import { ConversationFilters } from './conversation-filters';
import { ConversationList } from './conversation-list';

const SEARCH_DEBOUNCE_MS = 300;

/** List on the left, the chosen conversation on the right (one at a time on small screens). */
export function ConversationsPage() {
  const tenantId = useTenantId();
  const queryClient = useQueryClient();
  const refreshing = useIsFetching({ queryKey: ['conversations', tenantId] }) > 0;
  const { conversationId } = useParams({ strict: false });
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<ConversationFilter>({});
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
      Actualizar
    </Button>
  );

  return (
    <>
      <PageHeader
        title="Conversaciones"
        description="Lo que el bot habló con tus clientes"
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
      <div className="grid gap-3.5 lg:h-[calc(100vh-190px)] lg:min-h-[420px] lg:grid-cols-[320px_1fr]">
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
              <EmptyState message="Elegí una conversación para ver los mensajes" />
            </div>
          ) : (
            <>
              <Link
                to="/t/$tenantId/conversations"
                params={{ tenantId }}
                className="flex items-center gap-1.5 border-b px-4 py-2 text-xs text-info lg:hidden"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
                Volver a la lista
              </Link>
              <ConversationDetail key={conversationId} tenantId={tenantId} conversationId={conversationId} />
            </>
          )}
          <p className="flex items-center gap-2 border-t bg-muted px-[18px] py-3 text-[13px] text-muted-foreground">
            <Eye className="h-3.5 w-3.5 shrink-0" aria-hidden />
            Solo lectura. Responder desde el portal queda para una etapa siguiente.
          </p>
        </Card>
      </div>
    </>
  );
}
