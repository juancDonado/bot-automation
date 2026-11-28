import * as Menu from '@radix-ui/react-dropdown-menu';
import { Check, ChevronDown, LogOut, Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type ConversationPipeline, type Loss, parseDealValue, type PipelineStage } from '@/domain/pipeline';
import { FormAlert } from '@/ui/components/form-alert';
import { Button } from '@/ui/components/ui/button';
import { Input } from '@/ui/components/ui/input';
import { cn } from '@/ui/lib/cn';
import { formatDealValue } from '@/ui/lib/format';
import { apiErrorMessage } from '@/ui/lib/form-errors';
import { stageName } from '@/ui/lib/stage-name';
import { TAG_DOTS, TAG_TONES } from '@/ui/lib/tag-colors';
import { LossReasonDialog } from '../pipeline/loss-reason-dialog';
import { usePipelineStages, useUpdateConversationPipeline } from '../pipeline/use-pipeline';

const ITEM =
  'flex cursor-pointer select-none items-center gap-2.5 rounded-md px-2.5 py-2 text-sm outline-none data-[highlighted]:bg-accent';

/** "1200000.00" → "1200000", "49.50" → "49.5": what the agent typed, not the stored format. */
function editableValue(dealValue: string | null): string {
  return dealValue === null ? '' : dealValue.replace(/\.?0+$/, '');
}

interface PipelineRowProps {
  tenantId: string;
  conversationId: string;
  pipeline: ConversationPipeline | null;
  /** Members who answer customers move it and set its value; the rest only read. */
  canEdit: boolean;
}

/** Stage (a colored pill with its menu) and deal value, in one line. */
export function PipelineRow({ tenantId, conversationId, pipeline, canEdit }: PipelineRowProps) {
  const { t } = useTranslation();
  const stages = usePipelineStages(tenantId).data ?? [];
  const update = useUpdateConversationPipeline(tenantId);
  const [editingValue, setEditingValue] = useState(false);
  // Losing a deal asks why first: the move waits here ("edit" corrects the reason of one already lost).
  const [askingLoss, setAskingLoss] = useState<{ stageId: string } | 'edit' | null>(null);
  const current = stages.find((stage) => stage.id === pipeline?.stageId) ?? null;
  const move = (stageId: string | null) => {
    if (stageId !== null && stages.find((stage) => stage.id === stageId)?.kind === 'LOST') {
      setAskingLoss({ stageId });
    } else update.mutate({ conversationId, change: { stageId } });
  };
  const saveLoss = (loss: Loss) => {
    const target = askingLoss === 'edit' || askingLoss === null ? {} : { stageId: askingLoss.stageId };
    update.mutate(
      { conversationId, change: { ...target, lossReason: loss.reason, lossNote: loss.note } },
      { onSuccess: () => setAskingLoss(null) },
    );
  };

  if (!pipeline && !canEdit) return null;

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-2">
        {canEdit ? (
          <StageMenu
            stages={stages}
            current={current}
            disabled={update.isPending || stages.length === 0}
            onMove={move}
          />
        ) : current ? (
          <StagePill stage={current} />
        ) : null}
        {pipeline && !editingValue ? (
          canEdit ? (
            <button
              type="button"
              aria-label={
                pipeline.dealValue ? t('conversations.pipeline.editValue') : t('conversations.pipeline.addValue')
              }
              className={cn(
                'group inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 tabular-nums hover:bg-accent',
                pipeline.dealValue ? 'font-semibold' : 'text-muted-foreground',
              )}
              onClick={() => setEditingValue(true)}
            >
              {pipeline.dealValue ? formatDealValue(pipeline.dealValue) : t('conversations.pipeline.addValue')}
              <Pencil className="h-3 w-3 text-muted-foreground" aria-hidden />
            </button>
          ) : pipeline.dealValue ? (
            <span className="font-semibold tabular-nums">{formatDealValue(pipeline.dealValue)}</span>
          ) : null
        ) : null}
      </div>
      {pipeline?.lossReason ? (
        <p className="flex flex-wrap items-baseline gap-x-1.5 text-xs text-muted-foreground">
          <span>
            {t(`pipeline.loss.reasons.${pipeline.lossReason}`)}
            {pipeline.lossNote ? ` · ${pipeline.lossNote}` : ''}
          </span>
          {canEdit ? (
            <button
              type="button"
              className="font-medium text-info hover:underline"
              onClick={() => setAskingLoss('edit')}
            >
              {t('pipeline.loss.edit')}
            </button>
          ) : null}
        </p>
      ) : null}
      {askingLoss ? (
        <LossReasonDialog
          initial={
            askingLoss === 'edit' && pipeline?.lossReason
              ? { reason: pipeline.lossReason, note: pipeline.lossNote }
              : null
          }
          busy={update.isPending}
          onConfirm={saveLoss}
          onCancel={() => setAskingLoss(null)}
        />
      ) : null}
      {pipeline && editingValue ? (
        <DealValueForm
          initial={editableValue(pipeline.dealValue)}
          busy={update.isPending}
          onCancel={() => setEditingValue(false)}
          onSave={(dealValue) =>
            update.mutate({ conversationId, change: { dealValue } }, { onSuccess: () => setEditingValue(false) })
          }
        />
      ) : null}
      {update.isError ? (
        <FormAlert>{apiErrorMessage(update.error, t('conversations.pipeline.saveFailed'))}</FormAlert>
      ) : null}
    </div>
  );
}

function StagePill({ stage, withChevron = false }: { stage: PipelineStage; withChevron?: boolean }) {
  const { t } = useTranslation();
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold',
        TAG_TONES[stage.color],
      )}
    >
      <span className={cn('h-2 w-2 rounded-full', TAG_DOTS[stage.color])} aria-hidden />
      {stageName(stage, t)}
      {withChevron ? <ChevronDown className="h-3 w-3" aria-hidden /> : null}
    </span>
  );
}

interface StageMenuProps {
  stages: readonly PipelineStage[];
  current: PipelineStage | null;
  disabled: boolean;
  onMove: (stageId: string | null) => void;
}

/** The pill opens the stages; outside the pipeline it is a small "+ Agregar al embudo". */
function StageMenu({ stages, current, disabled, onMove }: StageMenuProps) {
  const { t } = useTranslation();
  return (
    <Menu.Root modal={false}>
      <Menu.Trigger
        disabled={disabled}
        aria-label={
          current
            ? t('conversations.pipeline.stageOf', { stage: stageName(current, t) })
            : t('conversations.pipeline.add')
        }
        className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
      >
        {current ? (
          <StagePill stage={current} withChevron />
        ) : (
          <span className="inline-flex items-center gap-1 rounded-full border border-dashed px-2.5 py-1 text-xs font-medium text-muted-foreground hover:bg-accent hover:text-foreground">
            <Plus className="h-3 w-3" aria-hidden />
            {t('conversations.pipeline.add')}
          </span>
        )}
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content
          align="start"
          sideOffset={6}
          className="z-50 min-w-[210px] rounded-xl border bg-card p-1.5 text-foreground shadow-2xl"
        >
          {stages.map((stage) => (
            <Menu.Item
              key={stage.id}
              className={ITEM}
              onSelect={() => (stage.id === current?.id ? undefined : onMove(stage.id))}
            >
              <span className={cn('h-2.5 w-2.5 rounded-full', TAG_DOTS[stage.color])} aria-hidden />
              {stageName(stage, t)}
              {stage.id === current?.id ? <Check className="ml-auto h-4 w-4" aria-hidden /> : null}
            </Menu.Item>
          ))}
          {current ? (
            <>
              <Menu.Separator className="my-1.5 h-px bg-border" />
              <Menu.Item className={ITEM} onSelect={() => onMove(null)}>
                <LogOut className="h-4 w-4 text-muted-foreground" aria-hidden />
                {t('conversations.pipeline.remove')}
              </Menu.Item>
            </>
          ) : null}
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}

function DealValueForm({
  initial,
  busy,
  onSave,
  onCancel,
}: {
  initial: string;
  busy: boolean;
  onSave: (dealValue: string | null) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const [text, setText] = useState(initial);
  const parsed = parseDealValue(text);
  const invalid = parsed === undefined;

  return (
    <form
      className="space-y-1"
      onSubmit={(event) => {
        event.preventDefault();
        if (invalid) return;
        if (text.trim() === initial) onCancel();
        else onSave(parsed);
      }}
    >
      <div className="flex items-center gap-1.5">
        <Input
          autoFocus
          aria-label={t('conversations.pipeline.value')}
          inputMode="decimal"
          className="h-8"
          placeholder={t('conversations.pipeline.valuePlaceholder')}
          aria-invalid={invalid}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') onCancel();
          }}
        />
        <Button type="submit" size="sm" disabled={invalid || busy}>
          {t('common.save')}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
          {t('common.cancel')}
        </Button>
      </div>
      {invalid ? (
        <p className="text-xs text-destructive">{t('conversations.pipeline.valueInvalid')}</p>
      ) : parsed ? (
        <p className="text-xs text-muted-foreground">{formatDealValue(parsed)}</p>
      ) : null}
    </form>
  );
}
