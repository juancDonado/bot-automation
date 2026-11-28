import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type ConversationTag, TAG_AI_DESCRIPTION_MAX, TAG_NAME_MAX, type TagColor, type TagInput } from '@/domain/tag';
import { ColorRadios } from '@/ui/components/color-radios';
import { FormAlert } from '@/ui/components/form-alert';
import { TagChip } from '@/ui/components/tag-chip';
import { Button } from '@/ui/components/ui/button';
import { Input } from '@/ui/components/ui/input';
import { Label } from '@/ui/components/ui/label';
import { Textarea } from '@/ui/components/ui/textarea';
import { apiErrorMessage } from '@/ui/lib/form-errors';
import { useServices } from '@/ui/services-context';
import { tagsKey } from '../conversations/use-tags';

interface TagFormProps {
  tenantId: string;
  /** The tag being edited; without it the form creates one. */
  tag?: ConversationTag;
  onDone?: () => void;
}

/** New tag or the edit of one: a name, a color of the palette and when the bot uses it. */
export function TagForm({ tenantId, tag, onDone }: TagFormProps) {
  const { t } = useTranslation();
  const { tags } = useServices();
  const queryClient = useQueryClient();
  const descriptionId = useId();
  const [name, setName] = useState(tag?.name ?? '');
  const [color, setColor] = useState<TagColor>(tag?.color ?? 'blue');
  const [description, setDescription] = useState(tag?.aiDescription ?? '');
  const save = useMutation({
    mutationFn: (input: TagInput) => (tag ? tags.update(tenantId, tag.id, input) : tags.create(tenantId, input)),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: tagsKey(tenantId) });
      // A renamed tag also changes the conversations that carry it.
      void queryClient.invalidateQueries({ queryKey: ['conversations', tenantId] });
      if (tag) onDone?.();
      else {
        setName('');
        setDescription('');
      }
    },
  });
  const nameLabel = tag ? t('conversations.tags.editLabel', { name: tag.name }) : t('conversations.tags.newLabel');
  const descriptionLabel = tag ? t('tags.descriptionOf', { name: tag.name }) : t('tags.description');

  return (
    <form
      className="space-y-3 rounded-lg border bg-muted/40 p-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (name.trim()) save.mutate({ name: name.trim(), color, aiDescription: description.trim() || null });
      }}
    >
      <Input
        aria-label={nameLabel}
        placeholder={t('conversations.tags.namePlaceholder')}
        maxLength={TAG_NAME_MAX}
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      <ColorRadios value={color} onChange={setColor} />
      <div className="space-y-1.5">
        <Label htmlFor={descriptionId}>{descriptionLabel}</Label>
        <Textarea
          id={descriptionId}
          className="min-h-16"
          placeholder={t('tags.descriptionPlaceholder')}
          maxLength={TAG_AI_DESCRIPTION_MAX}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
        />
        <p className="text-xs text-muted-foreground">{t('tags.descriptionHint')}</p>
      </div>
      <div className="flex items-center gap-2">
        {name.trim() ? <TagChip name={name.trim()} color={color} /> : null}
        <span className="ml-auto flex gap-2">
          {tag ? (
            <Button type="button" size="sm" variant="ghost" onClick={onDone}>
              {t('common.cancel')}
            </Button>
          ) : null}
          <Button type="submit" size="sm" disabled={!name.trim() || save.isPending}>
            {tag ? t('common.save') : t('conversations.tags.create')}
          </Button>
        </span>
      </div>
      {save.isError ? <FormAlert>{apiErrorMessage(save.error, t('common.saveFailed'))}</FormAlert> : null}
    </form>
  );
}
