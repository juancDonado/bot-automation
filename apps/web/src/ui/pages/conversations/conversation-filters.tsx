import { Channel, CHANNEL_LABEL } from '@/domain/channel';
import {
  CONVERSATION_STATUS_LABEL,
  ConversationStatus,
  type ConversationFilter,
  type ConversationSort,
} from '@/domain/conversation';
import type { ReactNode } from 'react';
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

const STATUS_OPTIONS: readonly SelectMenuOption<ConversationStatus | typeof ALL>[] = [
  { value: ALL, label: 'Todos los estados', icon: <Layers className={ICON} aria-hidden /> },
  ...Object.values(ConversationStatus).map((status) => ({
    value: status,
    label: CONVERSATION_STATUS_LABEL[status],
    icon: STATUS_ICON[status],
  })),
];

const SORT_OPTIONS: readonly SelectMenuOption<ConversationSort>[] = [
  { value: 'newest', label: 'Más recientes', icon: <ArrowDownWideNarrow className={ICON} aria-hidden /> },
  { value: 'oldest', label: 'Más antiguas', icon: <ArrowUpNarrowWide className={ICON} aria-hidden /> },
];

const CHANNEL_OPTIONS: readonly SelectMenuOption<Channel | typeof ALL>[] = [
  { value: ALL, label: 'Todos los canales', icon: <Layers className={ICON} aria-hidden /> },
  ...Object.values(Channel).map((channel) => ({
    value: channel,
    label: CHANNEL_LABEL[channel],
    icon: <ChannelIcon channel={channel} size="xs" />,
  })),
];

interface ConversationFiltersProps {
  /** Text in the search box (the request waits until the user stops typing). */
  search: string;
  onSearchChange: (search: string) => void;
  filter: ConversationFilter;
  onFilterChange: (filter: ConversationFilter) => void;
}

export function ConversationFilters({ search, onSearchChange, filter, onFilterChange }: ConversationFiltersProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Input
        type="search"
        aria-label="Buscar"
        className="h-9 w-full sm:w-60"
        placeholder="Buscar por nombre o teléfono…"
        value={search}
        onChange={(event) => onSearchChange(event.target.value)}
      />
      <SelectMenu
        aria-label="Estado"
        className="h-9 w-auto min-w-[190px]"
        value={filter.status ?? ALL}
        options={STATUS_OPTIONS}
        onChange={(status) => onFilterChange({ ...filter, status: status === ALL ? undefined : status })}
      />
      <SelectMenu
        aria-label="Canal"
        className="h-9 w-auto min-w-[170px]"
        value={filter.channel ?? ALL}
        options={CHANNEL_OPTIONS}
        onChange={(channel) => onFilterChange({ ...filter, channel: channel === ALL ? undefined : channel })}
      />
      <SelectMenu
        aria-label="Ordenar"
        className="h-9 w-auto min-w-[160px]"
        value={filter.sort ?? 'newest'}
        options={SORT_OPTIONS}
        onChange={(sort) => onFilterChange({ ...filter, sort: sort === 'newest' ? undefined : sort })}
      />
    </div>
  );
}
