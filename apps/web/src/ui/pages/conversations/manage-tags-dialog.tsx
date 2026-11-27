import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type ConversationTag, TAG_COLORS, TAG_NAME_MAX, type TagColor, type TagInput } from '@/domain/tag';
import { FormAlert } from '@/ui/components/form-alert';
import { TagChip } from '@/ui/components/tag-chip';
import { TAG_DOTS } from '@/ui/lib/tag-colors';
import { Button } from '@/ui/components/ui/button';
import { Dialog } from '@/ui/components/ui/dialog';
import { Input } from '@/ui/components/ui/input';
import { cn } from '@/ui/lib/cn';
import { apiErrorMessage } from '@/ui/lib/form-errors';
import { useServices } from '@/ui/services-context';
import { tagsKey, useTags } from './use-tags';

/** The company's tags, as its owner defines them: create, rename, recolor and delete. */
export function ManageTagsDialog({ tenantId, onClose }: { tenantId: string; onClose: () => void }) {
  const { t } = useTranslation();
  const tags = useTags(tenantId);
  const [editingId, setEditingId] = useState<string | null>(null);

  return (
    <Dialog
      open
      onOpenChange={(open) => (open ? undefined : onClose())}
      title={t('conversations.tags.manageTitle')}
      description={t('conversations.tags.manageHint')}
    >
      <div className="space-y-4">
        <TagForm tenantId={tenantId} />
        <ul className="max-h-72 space-y-1.5 overflow-y-auto">
          {(tags.data ?? []).map((tag) =>
            editingId === tag.id ? (
              <li key={tag.id}>
                <TagForm tenantId={tenantId} tag={tag} onDone={() => setEditingId(null)} />
              </li>
            ) : (
              <TagRow key={tag.id} tenantId={tenantId} tag={tag} onEdit={() => setEditingId(tag.id)} />
            ),
          )}
        </ul>
      </div>
    </Dialog>
  );
}

function TagRow({ tenantId, tag, onEdit }: { tenantId: string; tag: ConversationTag; onEdit: () => void }) {
  const { t } = useTranslation();
  const { tags } = useServices();
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const remove = useMutation({
    mutationFn: () => tags.remove(tenantId, tag.id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: tagsKey(tenantId) }),
  });

  return (
    <li className="flex items-center gap-2 rounded-lg border px-3 py-2">
      <TagChip name={tag.name} color={tag.color} />
      <span className="ml-auto flex items-center gap-1">
        {confirming ? (
          <>
            <span className="text-xs text-muted-foreground">{t('conversations.tags.deleteHint')}</span>
            <Button
              size="sm"
              variant="danger"
              aria-label={t('conversations.tags.confirmDelete', { name: tag.name })}
              disabled={remove.isPending}
              onClick={() => remove.mutate()}
            >
              {t('common.delete')}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setConfirming(false)}>
              {t('common.cancel')}
            </Button>
          </>
        ) : (
          <>
            <Button
              size="sm"
              variant="ghost"
              aria-label={t('conversations.tags.edit', { name: tag.name })}
              onClick={onEdit}
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden />
            </Button>
            <Button
              size="sm"
              variant="ghost"
              aria-label={t('conversations.tags.delete', { name: tag.name })}
              onClick={() => setConfirming(true)}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden />
            </Button>
          </>
        )}
      </span>
      {remove.isError ? <FormAlert>{apiErrorMessage(remove.error, t('common.saveFailed'))}</FormAlert> : null}
    </li>
  );
}

/** New tag (without `tag`) or the edit of one: a name and a color of the palette. */
function TagForm({ tenantId, tag, onDone }: { tenantId: string; tag?: ConversationTag; onDone?: () => void }) {
  const { t } = useTranslation();
  const { tags } = useServices();
  const queryClient = useQueryClient();
  const [name, setName] = useState(tag?.name ?? '');
  const [color, setColor] = useState<TagColor>(tag?.color ?? 'blue');
  const save = useMutation({
    mutationFn: (input: TagInput) => (tag ? tags.update(tenantId, tag.id, input) : tags.create(tenantId, input)),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: tagsKey(tenantId) });
      if (tag) onDone?.();
      else setName('');
    },
  });
  const label = tag ? t('conversations.tags.editLabel', { name: tag.name }) : t('conversations.tags.newLabel');

  return (
    <form
      className="space-y-2 rounded-lg border bg-muted/40 p-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (name.trim()) save.mutate({ name: name.trim(), color });
      }}
    >
      <div className="flex items-center gap-2">
        <Input
          aria-label={label}
          placeholder={t('conversations.tags.namePlaceholder')}
          maxLength={TAG_NAME_MAX}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <Button type="submit" size="sm" disabled={!name.trim() || save.isPending}>
          {tag ? t('common.save') : t('conversations.tags.create')}
        </Button>
        {tag ? (
          <Button type="button" size="sm" variant="ghost" onClick={onDone}>
            {t('common.cancel')}
          </Button>
        ) : null}
      </div>
      <div role="radiogroup" aria-label={t('conversations.tags.color')} className="flex flex-wrap gap-1.5">
        {TAG_COLORS.map((option) => (
          <button
            key={option}
            type="button"
            role="radio"
            aria-checked={color === option}
            aria-label={t(`conversations.tags.colors.${option}`)}
            onClick={() => setColor(option)}
            className={cn(
              'grid h-7 w-7 place-items-center rounded-full border-2 border-transparent transition-colors',
              color === option && 'border-foreground',
            )}
          >
            <span className={cn('h-4 w-4 rounded-full', TAG_DOTS[option])} aria-hidden />
          </button>
        ))}
      </div>
      {name.trim() ? <TagChip name={name.trim()} color={color} /> : null}
      {save.isError ? <FormAlert>{apiErrorMessage(save.error, t('common.saveFailed'))}</FormAlert> : null}
    </form>
  );
}
