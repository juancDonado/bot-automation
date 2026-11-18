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

  return (
    <>
      <PageHeader
        title="Conversaciones"
        description="Lo que el bot habló con tus clientes"
        actions={
          <Button
            variant="outline"
            size="sm"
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
        }
      />
      <p className="mb-4 flex items-center gap-2 rounded-lg border border-cy/30 bg-cy/5 px-3 py-2 text-xs text-muted">
        <Eye className="h-3.5 w-3.5 shrink-0" aria-hidden />
        Vista de solo lectura: las respuestas las maneja el bot
      </p>
      <div className="grid gap-4 lg:grid-cols-[360px_1fr]">
        <Card className={cn('overflow-hidden', conversationId !== undefined && 'hidden lg:block')}>
          <div className="border-b p-3">
            <ConversationFilters
              search={search}
              onSearchChange={setSearch}
              filter={filter}
              onFilterChange={setFilter}
            />
          </div>
          <div className="max-h-[65vh] overflow-y-auto">
            <ConversationList tenantId={tenantId} filter={effectiveFilter} />
          </div>
        </Card>
        <Card className={cn('min-h-[50vh] overflow-hidden', conversationId === undefined && 'hidden lg:block')}>
          {conversationId === undefined ? (
            <EmptyState message="Elegí una conversación para ver los mensajes" />
          ) : (
            <>
              <Link
                to="/t/$tenantId/conversations"
                params={{ tenantId }}
                className="flex items-center gap-1.5 border-b px-4 py-2 text-xs text-cy lg:hidden"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
                Volver a la lista
              </Link>
              <ConversationDetail key={conversationId} tenantId={tenantId} conversationId={conversationId} />
            </>
          )}
        </Card>
      </div>
    </>
  );
}
