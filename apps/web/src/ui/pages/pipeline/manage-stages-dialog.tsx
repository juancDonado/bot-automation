import { useMutation } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '@/application/errors';
import { type PipelineStage, STAGE_NAME_MAX, type StageInput } from '@/domain/pipeline';
import type { TagColor } from '@/domain/tag';
import { ColorRadios } from '@/ui/components/color-radios';
import { FormAlert } from '@/ui/components/form-alert';
import { Button } from '@/ui/components/ui/button';
import { Dialog } from '@/ui/components/ui/dialog';
import { Input } from '@/ui/components/ui/input';
import { SelectMenu } from '@/ui/components/ui/select-menu';
import { cn } from '@/ui/lib/cn';
import { apiErrorMessage } from '@/ui/lib/form-errors';
import { stageName } from '@/ui/lib/stage-name';
import { TAG_DOTS } from '@/ui/lib/tag-colors';
import { useServices } from '@/ui/services-context';
import { usePipelineStages, useRefreshPipeline } from './use-pipeline';

/** The company's stages, as its owner shapes them: create, rename, recolor, reorder and delete. */
export function ManageStagesDialog({ tenantId, onClose }: { tenantId: string; onClose: () => void }) {
  const { t } = useTranslation();
  const { pipeline } = useServices();
  const stages = usePipelineStages(tenantId).data ?? [];
  const refresh = useRefreshPipeline(tenantId);
  const [editingId, setEditingId] = useState<string | null>(null);
  const open = stages.filter((stage) => stage.kind === 'OPEN');
  const reorder = useMutation({
    mutationFn: (ids: string[]) => pipeline.reorderStages(tenantId, ids),
    onSettled: refresh,
  });

  const swap = (index: number, other: number) => {
    const ids = open.map((stage) => stage.id);
    const [a, b] = [ids[index], ids[other]];
    if (a === undefined || b === undefined) return;
    ids[index] = b;
    ids[other] = a;
    reorder.mutate(ids);
  };

  return (
    <Dialog
      open
      onOpenChange={(isOpen) => (isOpen ? undefined : onClose())}
      title={t('pipeline.manage.title')}
      description={t('pipeline.manage.hint')}
    >
      <div className="space-y-4">
        <StageForm tenantId={tenantId} />
        <ol className="max-h-80 space-y-1.5 overflow-y-auto">
          {stages.map((stage) =>
            editingId === stage.id ? (
              <li key={stage.id}>
                <StageForm tenantId={tenantId} stage={stage} onDone={() => setEditingId(null)} />
              </li>
            ) : (
              <StageRow
                key={stage.id}
                tenantId={tenantId}
                stage={stage}
                stages={stages}
                index={open.indexOf(stage)}
                openCount={open.length}
                busy={reorder.isPending}
                onEdit={() => setEditingId(stage.id)}
                onMove={swap}
              />
            ),
          )}
        </ol>
        {reorder.isError ? <FormAlert>{apiErrorMessage(reorder.error, t('common.saveFailed'))}</FormAlert> : null}
      </div>
    </Dialog>
  );
}

interface StageRowProps {
  tenantId: string;
  stage: PipelineStage;
  stages: readonly PipelineStage[];
  /** Position among the open stages; -1 for won and lost. */
  index: number;
  openCount: number;
  busy: boolean;
  onEdit: () => void;
  onMove: (index: number, other: number) => void;
}

function StageRow({ tenantId, stage, stages, index, openCount, busy, onEdit, onMove }: StageRowProps) {
  const { t } = useTranslation();
  const { pipeline } = useServices();
  const refresh = useRefreshPipeline(tenantId);
  const [confirming, setConfirming] = useState(false);
  const [moveTo, setMoveTo] = useState<string | null>(null);
  const remove = useMutation({
    mutationFn: () => pipeline.removeStage(tenantId, stage.id, moveTo),
    onSuccess: refresh,
  });
  const name = stageName(stage, t);
  // The API says how many conversations the stage holds when it needs a stage to move them to.
  const needsTarget = remove.error instanceof ApiError && remove.error.code === 'PIPELINE_STAGE_NOT_EMPTY';
  const isOpen = stage.kind === 'OPEN';
  const canDelete = isOpen && openCount > 1;

  return (
    <li className="space-y-2 rounded-lg border px-3 py-2">
      <div className="flex items-center gap-2">
        <span className={cn('h-2.5 w-2.5 shrink-0 rounded-full', TAG_DOTS[stage.color])} aria-hidden />
        <span className="truncate text-sm font-medium">{name}</span>
        {!isOpen ? (
          <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
            {stage.kind === 'WON' ? t('pipeline.manage.won') : t('pipeline.manage.lost')}
          </span>
        ) : null}
        <span className="ml-auto flex items-center gap-0.5">
          {isOpen ? (
            <>
              <Button
                size="sm"
                variant="ghost"
                aria-label={t('pipeline.manage.moveUp', { name })}
                disabled={busy || index <= 0}
                onClick={() => onMove(index, index - 1)}
              >
                <ArrowUp className="h-3.5 w-3.5" aria-hidden />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                aria-label={t('pipeline.manage.moveDown', { name })}
                disabled={busy || index >= openCount - 1}
                onClick={() => onMove(index, index + 1)}
              >
                <ArrowDown className="h-3.5 w-3.5" aria-hidden />
              </Button>
            </>
          ) : null}
          <Button size="sm" variant="ghost" aria-label={t('pipeline.manage.nameOf', { name })} onClick={onEdit}>
            <Pencil className="h-3.5 w-3.5" aria-hidden />
          </Button>
          {canDelete ? (
            <Button
              size="sm"
              variant="ghost"
              aria-label={t('pipeline.manage.delete', { name })}
              onClick={() => setConfirming(true)}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden />
            </Button>
          ) : null}
        </span>
      </div>
      {confirming ? (
        <div className="flex flex-wrap items-center gap-2">
          {needsTarget ? (
            <>
              <span className="text-xs text-muted-foreground">{t('pipeline.manage.moveConversations')}</span>
              <SelectMenu
                aria-label={t('pipeline.manage.moveConversationsOf', { name })}
                className="h-8 w-auto"
                value={moveTo ?? ''}
                placeholder={t('common.pickOption')}
                options={stages
                  .filter((other) => other.id !== stage.id)
                  .map((other) => ({ value: other.id, label: stageName(other, t) }))}
                onChange={setMoveTo}
              />
            </>
          ) : (
            <span className="text-xs text-muted-foreground">{t('conversations.tags.deleteHint')}</span>
          )}
          <Button
            size="sm"
            variant="danger"
            aria-label={t('pipeline.manage.confirmDelete', { name })}
            disabled={remove.isPending || (needsTarget && moveTo === null)}
            onClick={() => remove.mutate()}
          >
            {t('common.delete')}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setConfirming(false)}>
            {t('common.cancel')}
          </Button>
        </div>
      ) : null}
      {remove.isError ? <FormAlert>{apiErrorMessage(remove.error, t('common.saveFailed'))}</FormAlert> : null}
    </li>
  );
}

/** New open stage (without `stage`) or the edit of any stage: a name and a palette color. */
function StageForm({ tenantId, stage, onDone }: { tenantId: string; stage?: PipelineStage; onDone?: () => void }) {
  const { t } = useTranslation();
  const { pipeline } = useServices();
  const refresh = useRefreshPipeline(tenantId);
  const [name, setName] = useState(stage ? stageName(stage, t) : '');
  const [color, setColor] = useState<TagColor>(stage?.color ?? 'blue');
  const save = useMutation({
    mutationFn: (input: StageInput) =>
      stage ? pipeline.updateStage(tenantId, stage.id, input) : pipeline.createStage(tenantId, input),
    onSuccess: async () => {
      await refresh();
      if (stage) onDone?.();
      else setName('');
    },
  });
  const label = stage ? t('pipeline.manage.nameOf', { name: stageName(stage, t) }) : t('pipeline.manage.newLabel');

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
          placeholder={t('pipeline.manage.namePlaceholder')}
          maxLength={STAGE_NAME_MAX}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <Button type="submit" size="sm" disabled={!name.trim() || save.isPending}>
          {stage ? t('common.save') : t('pipeline.manage.create')}
        </Button>
        {stage ? (
          <Button type="button" size="sm" variant="ghost" onClick={onDone}>
            {t('common.cancel')}
          </Button>
        ) : null}
      </div>
      <ColorRadios
        value={color}
        onChange={setColor}
        label={stage ? t('pipeline.manage.colorOf', { name }) : undefined}
      />
      {save.isError ? <FormAlert>{apiErrorMessage(save.error, t('common.saveFailed'))}</FormAlert> : null}
    </form>
  );
}
