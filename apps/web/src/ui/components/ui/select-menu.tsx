import * as Menu from '@radix-ui/react-dropdown-menu';
import { Check, ChevronDown, Search } from 'lucide-react';
import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/ui/lib/cn';

export interface SelectMenuOption<V extends string = string> {
  readonly value: V;
  readonly label: string;
  /** Decorative mark before the label (the label always names the option). */
  readonly icon?: ReactNode;
  /** Small number at the right, such as how many items the option has. */
  readonly count?: number;
}

interface SelectMenuProps<V extends string> {
  value: V;
  onChange: (value: V) => void;
  options: readonly SelectMenuOption<V>[];
  /** Shown on the button when no option has the current value. */
  placeholder?: string;
  /** Search box above the options; on by default from 7 options. */
  searchable?: boolean;
  searchPlaceholder?: string;
  disabled?: boolean;
  /** `sidebar` sits on the dark navigation column. */
  variant?: 'field' | 'sidebar';
  className?: string;
  id?: string;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  'aria-invalid'?: boolean;
  'aria-describedby'?: string;
}

const SEARCH_FROM = 7;

function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
}

/**
 * The portal's select: a button that opens a list of options with icons, counts, a check on
 * the chosen one and, for long lists, a search box. Used instead of the native <select>.
 */
export function SelectMenu<V extends string>({
  value,
  onChange,
  options,
  placeholder,
  searchable = options.length >= SEARCH_FROM,
  searchPlaceholder,
  disabled = false,
  variant = 'field',
  className,
  ...aria
}: SelectMenuProps<V>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const listRef = useRef<HTMLDivElement>(null);
  const selected = options.find((option) => option.value === value);
  const shown = search.trim()
    ? options.filter((option) => normalize(option.label).includes(normalize(search.trim())))
    : options;

  const onSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      listRef.current?.querySelector<HTMLElement>('[role="menuitemradio"]')?.focus();
      return;
    }
    if (event.key === 'Enter' && shown[0]) {
      event.preventDefault();
      onChange(shown[0].value);
      setOpen(false);
      return;
    }
    // Typing belongs to the search box, not to the menu's jump-to-letter.
    if (event.key !== 'Escape' && event.key !== 'Tab') event.stopPropagation();
  };

  return (
    <Menu.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setSearch('');
        // A long list opens on the chosen option, not on its first one (jsdom has no scrollIntoView).
        if (next) {
          requestAnimationFrame(() =>
            listRef.current
              ?.querySelector<HTMLElement>('[data-state="checked"]')
              ?.scrollIntoView?.({ block: 'center' }),
          );
        }
      }}
      modal={false}
    >
      <Menu.Trigger
        disabled={disabled}
        {...aria}
        className={cn(
          'group inline-flex h-10 items-center gap-2 rounded-md border px-3 text-left text-sm transition-colors focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60',
          variant === 'field'
            ? 'w-full border-input bg-card text-foreground shadow-card hover:border-muted-foreground/40 focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:border-primary data-[state=open]:ring-2 data-[state=open]:ring-primary/20 aria-[invalid=true]:border-destructive'
            : 'w-full border-sidebar-border bg-white/5 text-[13px] font-medium text-white hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-white/70',
          className,
        )}
      >
        {selected?.icon ? <span className="flex flex-none items-center">{selected.icon}</span> : null}
        <span className={cn('min-w-0 flex-1 truncate', !selected && 'text-muted-foreground')}>
          {selected?.label ?? placeholder ?? t('common.pickOption')}
        </span>
        {selected?.count !== undefined ? <CountBadge count={selected.count} /> : null}
        <ChevronDown
          aria-hidden
          className="h-4 w-4 flex-none opacity-60 transition-transform group-data-[state=open]:rotate-180"
        />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content
          align="start"
          sideOffset={6}
          className="z-50 flex max-h-[min(380px,var(--radix-dropdown-menu-content-available-height))] w-[var(--radix-dropdown-menu-trigger-width)] min-w-[220px] flex-col overflow-hidden rounded-xl border bg-card text-foreground shadow-2xl outline-none focus-visible:ring-0 focus-visible:ring-offset-0"
          onFocus={(event) => {
            // Opening focuses the list; with a search box, start there instead.
            if (searchable && event.target === event.currentTarget) {
              event.currentTarget.querySelector<HTMLInputElement>('input')?.focus();
            }
          }}
        >
          {searchable ? (
            <div className="flex-none border-b p-2">
              <label className="flex items-center gap-2 rounded-md border border-input px-2.5 focus-within:border-primary">
                <Search className="h-3.5 w-3.5 flex-none text-muted-foreground" aria-hidden />
                <input
                  type="search"
                  aria-label={searchPlaceholder ?? t('common.search')}
                  placeholder={searchPlaceholder ?? t('common.search')}
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  onKeyDown={onSearchKeyDown}
                  className="h-8 w-full bg-transparent text-sm outline-none focus-visible:ring-0 focus-visible:ring-offset-0 placeholder:text-muted-foreground/80"
                />
              </label>
              <p className="mt-1.5 flex justify-between px-0.5 text-[11px] text-muted-foreground">
                <span>{t('common.searchResults', { count: shown.length })}</span>
                <span>{t('common.searchTotal', { total: options.length })}</span>
              </p>
            </div>
          ) : null}
          {/* Shrinks to the room left on screen and scrolls there, instead of being cut by the window. */}
          <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto p-1.5">
            <Menu.RadioGroup value={value} onValueChange={(next) => onChange(next as V)}>
              {shown.map((option) => (
                <Menu.RadioItem
                  key={option.value}
                  value={option.value}
                  textValue={option.label}
                  className="flex cursor-pointer select-none items-center gap-2.5 rounded-md px-2.5 py-2 text-sm outline-none focus-visible:ring-0 focus-visible:ring-offset-0 data-[highlighted]:bg-accent data-[state=checked]:bg-primary/5 data-[state=checked]:font-medium data-[state=checked]:text-primary"
                >
                  {option.icon ? (
                    <span className="flex w-4 flex-none items-center justify-center text-muted-foreground">
                      {option.icon}
                    </span>
                  ) : null}
                  <span className="min-w-0 flex-1 truncate">{option.label}</span>
                  {option.count !== undefined ? <CountBadge count={option.count} /> : null}
                  <span className="flex w-4 flex-none justify-center">
                    <Menu.ItemIndicator>
                      <Check className="h-4 w-4" aria-hidden />
                    </Menu.ItemIndicator>
                  </span>
                </Menu.RadioItem>
              ))}
            </Menu.RadioGroup>
            {shown.length === 0 ? (
              <p className="px-2.5 py-3 text-center text-sm text-muted-foreground">{t('common.noResults')}</p>
            ) : null}
          </div>
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}

function CountBadge({ count }: { count: number }) {
  return (
    <span className="flex-none rounded-md border bg-muted px-1.5 text-[11px] font-semibold tabular-nums text-muted-foreground">
      {count}
    </span>
  );
}
