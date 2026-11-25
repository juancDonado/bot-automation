import { Channel, CHANNEL_LABEL } from '@/domain/channel';
import { ConversationStatus, type ConversationFilter, type ConversationSort } from '@/domain/conversation';
import type { TFunction } from 'i18next';
import { useMemo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Archive,
  ArrowDownWideNarrow,
  ArrowUpNarrowWide,
  Bot,
  CircleCheck,
  Layers,
  MessageCircle,
  UserRound,
} from 'lucide-react';
import { Input } from '@/ui/components/ui/input';
import { SelectMenu, type SelectMenuOption } from '@/ui/components/ui/select-menu';
import { ChannelIcon } from '../channels/channel-icon';

const ALL = 'ALL';
const ICON = 'h-4 w-4';

const STATUS_ICON: Readonly<Record<ConversationStatus, ReactNode>> = {
  [ConversationStatus.OPEN]: <MessageCircle className={ICON} aria-hidden />,
  [ConversationStatus.WAITING_AI]: <Bot className={ICON} aria-hidden />,
  [ConversationStatus.WAITING_HUMAN]: <UserRound className={ICON} aria-hidden />,
  [ConversationStatus.CLOSED]: <CircleCheck className={ICON} aria-hidden />,
  [ConversationStatus.ARCHIVED]: <Archive className={ICON} aria-hidden />,
};

function filterOptions(t: TFunction) {
  const status: readonly SelectMenuOption<ConversationStatus | typeof ALL>[] = [
    { value: ALL, label: t('conversations.filters.allStatuses'), icon: <Layers className={ICON} aria-hidden /> },
    ...Object.values(ConversationStatus).map((value) => ({
      value,
      label: t(`conversations.status.${value}`),
      icon: STATUS_ICON[value],
    })),
  ];
  const sort: readonly SelectMenuOption<ConversationSort>[] = [
    {
      value: 'newest',
      label: t('conversations.filters.newest'),
      icon: <ArrowDownWideNarrow className={ICON} aria-hidden />,
    },
    {
      value: 'oldest',
      label: t('conversations.filters.oldest'),
      icon: <ArrowUpNarrowWide className={ICON} aria-hidden />,
    },
  ];
  const channel: readonly SelectMenuOption<Channel | typeof ALL>[] = [
    { value: ALL, label: t('conversations.filters.allChannels'), icon: <Layers className={ICON} aria-hidden /> },
    ...Object.values(Channel).map((value) => ({
      value,
      label: CHANNEL_LABEL[value],
      icon: <ChannelIcon channel={value} size="xs" />,
    })),
  ];
  return { status, sort, channel };
}

interface ConversationFiltersProps {
  /** Text in the search box (the request waits until the user stops typing). */
  search: string;
  onSearchChange: (search: string) => void;
  filter: ConversationFilter;
  onFilterChange: (filter: ConversationFilter) => void;
}

export function ConversationFilters({ search, onSearchChange, filter, onFilterChange }: ConversationFiltersProps) {
  const { t } = useTranslation();
  const options = useMemo(() => filterOptions(t), [t]);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Input
        type="search"
        aria-label={t('conversations.filters.search')}
        className="h-9 w-full sm:w-60"
        placeholder={t('conversations.filters.searchPlaceholder')}
        value={search}
        onChange={(event) => onSearchChange(event.target.value)}
      />
      <SelectMenu
        aria-label={t('conversations.filters.status')}
        className="h-9 w-auto min-w-[190px]"
        value={filter.status ?? ALL}
        options={options.status}
        onChange={(status) => onFilterChange({ ...filter, status: status === ALL ? undefined : status })}
      />
      <SelectMenu
        aria-label={t('conversations.filters.channel')}
        className="h-9 w-auto min-w-[170px]"
        value={filter.channel ?? ALL}
        options={options.channel}
        onChange={(channel) => onFilterChange({ ...filter, channel: channel === ALL ? undefined : channel })}
      />
      <SelectMenu
        aria-label={t('conversations.filters.sort')}
        className="h-9 w-auto min-w-[160px]"
        value={filter.sort ?? 'newest'}
        options={options.sort}
        onChange={(sort) => onFilterChange({ ...filter, sort: sort === 'newest' ? undefined : sort })}
      />
    </div>
  );
}
