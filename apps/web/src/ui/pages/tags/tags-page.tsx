import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Pencil, Sparkles, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { can } from '@/domain/permissions';
import type { ConversationTag } from '@/domain/tag';
import { FormAlert } from '@/ui/components/form-alert';
import { PageHeader } from '@/ui/components/page-header';
import { ErrorState, LoadingState } from '@/ui/components/query-states';
import { TagChip } from '@/ui/components/tag-chip';
import { Button } from '@/ui/components/ui/button';
import { Card } from '@/ui/components/ui/card';
import { apiErrorMessage } from '@/ui/lib/form-errors';
import { useServices } from '@/ui/services-context';
import { useSession } from '@/ui/session';
import { useTenantId } from '@/ui/tenant';
import { tagsKey, useTags } from '../conversations/use-tags';
import { TagForm } from './tag-form';

/** The company's tags: everyone sees them (and how many conversations carry each); the owner defines them. */
export function TagsPage() {
  const { t } = useTranslation();
  const tenantId = useTenantId();
  const user = useSession();
  const canManage = can(user, 'tags.manage');
  const tags = useTags(tenantId);
  const [editingId, setEditingId] = useState<string | null>(null);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <PageHeader
        title={t('tags.title')}
        description={t('tags.subtitle')}
        actions={canManage ? <AutoTagButton tenantId={tenantId} /> : null}
      />
      <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        {canManage ? (
          <Card className="h-fit p-4">
            <h2 className="mb-3 text-sm font-semibold">{t('tags.new')}</h2>
            <TagForm tenantId={tenantId} />
          </Card>
        ) : null}
        <Card className="flex min-h-0 flex-col p-4 lg:max-h-[calc(100vh-12rem)]">
          {tags.isPending ? (
            <LoadingState label={t('tags.loading')} />
          ) : tags.isError ? (
            <ErrorState message={t('tags.failed')} onRetry={() => void tags.refetch()} />
          ) : tags.data.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {canManage ? t('tags.emptyOwner') : t('conversations.tags.none')}
            </p>
          ) : (
            <ul className="min-h-0 space-y-2 overflow-y-auto">
              {tags.data.map((tag) =>
                editingId === tag.id ? (
                  <li key={tag.id} aria-label={tag.name}>
                    <TagForm tenantId={tenantId} tag={tag} onDone={() => setEditingId(null)} />
                  </li>
                ) : (
                  <TagRow
                    key={tag.id}
                    tenantId={tenantId}
                    tag={tag}
                    canManage={canManage}
                    onEdit={() => setEditingId(tag.id)}
                  />
                ),
              )}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

interface TagRowProps {
  tenantId: string;
  tag: ConversationTag;
  canManage: boolean;
  onEdit: () => void;
}

function TagRow({ tenantId, tag, canManage, onEdit }: TagRowProps) {
  const { t } = useTranslation();
  const { tags } = useServices();
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const remove = useMutation({
    mutationFn: () => tags.remove(tenantId, tag.id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: tagsKey(tenantId) });
      // Deleting a tag takes it off every conversation.
      void queryClient.invalidateQueries({ queryKey: ['conversations', tenantId] });
    },
  });

  return (
    <li aria-label={tag.name} className="flex flex-wrap items-start gap-x-3 gap-y-1 rounded-lg border px-3 py-2.5">
      <TagChip name={tag.name} color={tag.color} className="mt-0.5" />
      <div className="min-w-0 flex-1">
        <p className={tag.aiDescription ? 'text-sm' : 'text-sm italic text-muted-foreground'}>
          {tag.aiDescription ?? t('tags.notUsedByBot')}
        </p>
        <p className="text-xs text-muted-foreground">
          {t('tags.conversationCount', { count: tag.conversationCount ?? 0 })}
        </p>
      </div>
      {canManage ? (
        <span className="flex items-center gap-1">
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
      ) : null}
      {remove.isError ? (
        <div className="w-full">
          <FormAlert>{apiErrorMessage(remove.error, t('common.saveFailed'))}</FormAlert>
        </div>
      ) : null}
    </li>
  );
}

/** Asks the bot to tag the company's recent conversations (owner only). */
function AutoTagButton({ tenantId }: { tenantId: string }) {
  const { t } = useTranslation();
  const { tags } = useServices();
  const run = useMutation({ mutationFn: () => tags.autoTagExisting(tenantId) });

  return (
    <div className="flex max-w-md flex-col items-end gap-1.5">
      <Button variant="outline" disabled={run.isPending} onClick={() => run.mutate()} title={t('tags.autoTagHint')}>
        <Sparkles className="h-4 w-4" aria-hidden />
        {t('tags.autoTag')}
      </Button>
      {run.isSuccess ? (
        <p role="status" className="text-xs text-muted-foreground">
          {t('tags.autoTagQueued', { count: run.data.queued })}
        </p>
      ) : null}
      {run.isError ? <FormAlert>{apiErrorMessage(run.error, t('common.saveFailed'))}</FormAlert> : null}
    </div>
  );
}
