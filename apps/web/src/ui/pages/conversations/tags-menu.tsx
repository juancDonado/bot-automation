import * as Menu from '@radix-ui/react-dropdown-menu';
import { Link } from '@tanstack/react-router';
import { useMutation } from '@tanstack/react-query';
import { Check, Plus, Settings2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { AppliedTag } from '@/domain/tag';
import { TagChip } from '@/ui/components/tag-chip';
import { useServices } from '@/ui/services-context';
import { useTags } from './use-tags';

interface TagsMenuProps {
  tenantId: string;
  conversationId: string;
  /** Tags the conversation carries now. */
  current: readonly AppliedTag[];
  /** The owner (and the platform admin) define the company's tags. */
  canManage: boolean;
  /** Runs after the tags of the conversation changed (refresh the chat and the list). */
  onChanged: () => void;
}

const ITEM =
  'flex cursor-pointer select-none items-center gap-2.5 rounded-md px-2.5 py-2 text-sm outline-none data-[highlighted]:bg-accent';

/** "+" of the tags section: mark or unmark the company's tags on this conversation; the owner also goes to manage them. */
export function TagsMenu({ tenantId, conversationId, current, canManage, onChanged }: TagsMenuProps) {
  const { t } = useTranslation();
  const { conversations } = useServices();
  const tags = useTags(tenantId);
  const save = useMutation({
    mutationFn: (tagIds: string[]) => conversations.setTags(tenantId, conversationId, tagIds),
    onSuccess: onChanged,
  });

  const marked = new Set(current.map((tag) => tag.id));
  const toggle = (tagId: string) => {
    const next = marked.has(tagId) ? [...marked].filter((id) => id !== tagId) : [...marked, tagId];
    save.mutate(next);
  };

  return (
    <>
      <Menu.Root modal={false}>
        <Menu.Trigger asChild>
          {/* Without tags it says what it does (like "+ Agregar al embudo"); next to chips a "+" is enough. */}
          {current.length === 0 ? (
            <button
              type="button"
              disabled={save.isPending}
              className="inline-flex items-center gap-1 rounded-full border border-dashed px-2.5 py-1 text-xs font-medium text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-60"
            >
              <Plus className="h-3 w-3" aria-hidden />
              {t('conversations.tags.add')}
            </button>
          ) : (
            <button
              type="button"
              disabled={save.isPending}
              aria-label={t('conversations.tags.change')}
              title={t('conversations.tags.change')}
              className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-dashed text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-60"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden />
            </button>
          )}
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Content
            align="start"
            sideOffset={6}
            className="z-50 max-h-[min(380px,var(--radix-dropdown-menu-content-available-height))] min-w-[220px] overflow-y-auto rounded-xl border bg-card p-1.5 text-foreground shadow-2xl"
          >
            {(tags.data ?? []).length === 0 ? (
              <p className="px-2.5 py-2 text-sm text-muted-foreground">
                {canManage ? t('conversations.tags.noneOwner') : t('conversations.tags.none')}
              </p>
            ) : (
              (tags.data ?? []).map((tag) => (
                <Menu.CheckboxItem
                  key={tag.id}
                  className={ITEM}
                  checked={marked.has(tag.id)}
                  textValue={tag.name}
                  onSelect={(event) => {
                    // Keep the menu open to mark several in a row.
                    event.preventDefault();
                    toggle(tag.id);
                  }}
                  aria-label={tag.name}
                >
                  <TagChip name={tag.name} color={tag.color} />
                  <span className="ml-auto flex w-4 justify-center">
                    <Menu.ItemIndicator>
                      <Check className="h-4 w-4" aria-hidden />
                    </Menu.ItemIndicator>
                  </span>
                </Menu.CheckboxItem>
              ))
            )}
            {canManage ? (
              <>
                <Menu.Separator className="my-1.5 h-px bg-border" />
                <Menu.Item className={ITEM} asChild>
                  <Link to="/t/$tenantId/tags" params={{ tenantId }}>
                    <Settings2 className="h-4 w-4 text-muted-foreground" aria-hidden />
                    {t('conversations.tags.manage')}
                  </Link>
                </Menu.Item>
              </>
            ) : null}
          </Menu.Content>
        </Menu.Portal>
      </Menu.Root>
    </>
  );
}
