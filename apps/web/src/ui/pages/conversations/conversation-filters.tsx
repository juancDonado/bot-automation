import { Channel, CHANNEL_LABEL } from '@/domain/channel';
import { CONVERSATION_STATUS_LABEL, ConversationStatus, type ConversationFilter } from '@/domain/conversation';
import { SELECT_CLASS } from '@/ui/components/ui/field-class';
import { Input } from '@/ui/components/ui/input';
import { cn } from '@/ui/lib/cn';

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
      <select
        aria-label="Estado"
        className={cn(SELECT_CLASS, 'w-auto')}
        value={filter.status ?? ''}
        onChange={(event) =>
          onFilterChange({ ...filter, status: (event.target.value || undefined) as ConversationStatus | undefined })
        }
      >
        <option value="">Todos los estados</option>
        {Object.values(ConversationStatus).map((status) => (
          <option key={status} value={status}>
            {CONVERSATION_STATUS_LABEL[status]}
          </option>
        ))}
      </select>
      <select
        aria-label="Canal"
        className={cn(SELECT_CLASS, 'w-auto')}
        value={filter.channel ?? ''}
        onChange={(event) =>
          onFilterChange({ ...filter, channel: (event.target.value || undefined) as Channel | undefined })
        }
      >
        <option value="">Todos los canales</option>
        {Object.values(Channel).map((channel) => (
          <option key={channel} value={channel}>
            {CHANNEL_LABEL[channel]}
          </option>
        ))}
      </select>
      <label className="flex items-center gap-2 text-sm text-muted-foreground">
        <input
          type="checkbox"
          className="h-4 w-4 accent-[rgb(var(--primary))]"
          checked={filter.onlyLeads ?? false}
          onChange={(event) => onFilterChange({ ...filter, onlyLeads: event.target.checked || undefined })}
        />
        Solo leads
      </label>
    </div>
  );
}
