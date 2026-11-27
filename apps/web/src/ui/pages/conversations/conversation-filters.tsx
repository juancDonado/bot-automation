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
  Tag,
  UserRound,
} from 'lucide-react';
import { Input } from '@/ui/components/ui/input';
import { SelectMenu, type SelectMenuOption } from '@/ui/components/ui/select-menu';
import { TAG_DOTS } from '@/ui/lib/tag-colors';
import { ChannelIcon } from '../channels/channel-icon';
import { useTags } from './use-tags';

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

interface ConversationSearchProps {
  /** Text in the search box (the request waits until the user stops typing). */
  value: string;
  onChange: (search: string) => void;
}

/** Search box on top of the list it filters. */
export function ConversationSearch({ value, onChange }: ConversationSearchProps) {
  const { t } = useTranslation();
  return (
    <Input
      type="search"
      aria-label={t('conversations.filters.search')}
      className="h-9 w-full"
      placeholder={t('conversations.filters.searchPlaceholder')}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

interface ConversationFiltersProps {
  tenantId: string;
  filter: ConversationFilter;
  onFilterChange: (filter: ConversationFilter) => void;
}

/** Status, channel, tag and order: each menu as wide as its label, in one row next to the views. */
export function ConversationFilters({ tenantId, filter, onFilterChange }: ConversationFiltersProps) {
  const { t } = useTranslation();
  const options = useMemo(() => filterOptions(t), [t]);
  const tags = useTags(tenantId).data ?? [];
  return (
    <div className="flex flex-wrap items-center gap-2">
      <SelectMenu
        aria-label={t('conversations.filters.status')}
        className="h-9 w-auto"
        value={filter.status ?? ALL}
        options={options.status}
        onChange={(status) => onFilterChange({ ...filter, status: status === ALL ? undefined : status })}
      />
      <SelectMenu
        aria-label={t('conversations.filters.channel')}
        className="h-9 w-auto"
        value={filter.channel ?? ALL}
        options={options.channel}
        onChange={(channel) => onFilterChange({ ...filter, channel: channel === ALL ? undefined : channel })}
      />
      {tags.length > 0 ? (
        <SelectMenu
          aria-label={t('conversations.filters.tag')}
          className="h-9 w-auto"
          value={filter.tagId ?? ALL}
          options={[
            { value: ALL, label: t('conversations.filters.allTags'), icon: <Tag className={ICON} aria-hidden /> },
            ...tags.map((tag) => ({
              value: tag.id,
              label: tag.name,
              icon: <span className={`h-2.5 w-2.5 rounded-full ${TAG_DOTS[tag.color]}`} />,
            })),
          ]}
          onChange={(tagId) => onFilterChange({ ...filter, tagId: tagId === ALL ? undefined : tagId })}
        />
      ) : null}
      <SelectMenu
        aria-label={t('conversations.filters.sort')}
        className="h-9 w-auto"
        value={filter.sort ?? 'newest'}
        options={options.sort}
        onChange={(sort) => onFilterChange({ ...filter, sort: sort === 'newest' ? undefined : sort })}
      />
    </div>
  );
}
