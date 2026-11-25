import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { ConversationCounts, ConversationFilter } from '@/domain/conversation';
import { cn } from '@/ui/lib/cn';
import { formatNumber } from '@/ui/lib/format';
import { conversationCountsKey } from '@/ui/query-keys';
import { useServices } from '@/ui/services-context';
import { LIVE_COUNTS } from './live';

type Tab = 'all' | 'unassigned' | 'mine' | 'leads';

const TABS: readonly Tab[] = ['all', 'unassigned', 'mine', 'leads'];

function tabOf(filter: ConversationFilter): Tab {
  if (filter.onlyLeads) return 'leads';
  return filter.view ?? 'all';
}

function withTab(filter: ConversationFilter, tab: Tab): ConversationFilter {
  const { view: _view, onlyLeads: _onlyLeads, ...rest } = filter;
  if (tab === 'leads') return { ...rest, onlyLeads: true };
  if (tab === 'all') return rest;
  return { ...rest, view: tab };
}

interface InboxTabsProps {
  tenantId: string;
  filter: ConversationFilter;
  onFilterChange: (filter: ConversationFilter) => void;
}

/** Kit segmented control with the number of each inbox view (LiveConnect-style counters). */
export function InboxTabs({ tenantId, filter, onFilterChange }: InboxTabsProps) {
  const { t } = useTranslation();
  const { conversations } = useServices();
  const counts = useQuery({
    queryKey: conversationCountsKey(tenantId),
    queryFn: () => conversations.counts(tenantId),
    ...LIVE_COUNTS,
  });
  const current = tabOf(filter);

  return (
    <div
      role="group"
      aria-label={t('conversations.tabs.label')}
      className="inline-flex flex-wrap gap-1 rounded-md bg-accent p-1"
    >
      {TABS.map((tab) => {
        const count = counts.data?.[tab satisfies keyof ConversationCounts];
        const pressed = tab === current;
        return (
          <button
            key={tab}
            type="button"
            aria-pressed={pressed}
            onClick={() => onFilterChange(withTab(filter, tab))}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-sm px-3 py-1.5 text-sm transition-colors',
              pressed
                ? 'bg-card font-medium text-foreground shadow-card'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {t(`conversations.tabs.${tab}`)}{' '}
            {count !== undefined ? (
              <span
                className={cn(
                  'rounded-full px-1.5 text-xs tabular-nums',
                  tab === 'unassigned' && count > 0 ? 'bg-warning/15 text-warning' : 'bg-muted text-muted-foreground',
                )}
              >
                {formatNumber(count)}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
