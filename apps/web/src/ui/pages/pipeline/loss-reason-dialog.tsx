import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type Loss, LOSS_NOTE_MAX, LOSS_REASONS, type LossReason } from '@/domain/pipeline';
import { Button } from '@/ui/components/ui/button';
import { Dialog } from '@/ui/components/ui/dialog';
import { Textarea } from '@/ui/components/ui/textarea';
import { cn } from '@/ui/lib/cn';

interface LossReasonDialogProps {
  /** The current loss when correcting it; absent when moving a deal to the lost stage. */
  initial?: Loss | null;
  busy: boolean;
  onConfirm: (loss: Loss) => void;
  onCancel: () => void;
}

/** Why the deal was lost: one of the fixed reasons (required) and a note (optional). */
export function LossReasonDialog({ initial, busy, onConfirm, onCancel }: LossReasonDialogProps) {
  const { t } = useTranslation();
  const noteId = useId();
  const [reason, setReason] = useState<LossReason | null>(initial?.reason ?? null);
  const [note, setNote] = useState(initial?.note ?? '');

  return (
    <Dialog
      open
      onOpenChange={(open) => (open ? undefined : onCancel())}
      title={t('pipeline.loss.title')}
      description={t('pipeline.loss.description')}
      className="max-w-md"
    >
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (reason) onConfirm({ reason, note: note.trim() || null });
        }}
      >
        <div role="radiogroup" aria-label={t('pipeline.loss.reasonLabel')} className="flex flex-wrap gap-2">
          {LOSS_REASONS.map((option) => (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={reason === option}
              onClick={() => setReason(option)}
              className={cn(
                'rounded-full border px-3 py-1.5 text-sm transition-colors hover:bg-accent',
                reason === option && 'border-foreground bg-accent font-medium',
              )}
            >
              {t(`pipeline.loss.reasons.${option}`)}
            </button>
          ))}
        </div>
        <div className="space-y-1.5">
          <label htmlFor={noteId} className="text-sm font-medium">
            {t('pipeline.loss.note')}
          </label>
          <Textarea
            id={noteId}
            rows={3}
            maxLength={LOSS_NOTE_MAX}
            placeholder={t('pipeline.loss.notePlaceholder')}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onCancel}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" variant={initial ? 'primary' : 'danger'} disabled={!reason || busy}>
            {initial ? t('pipeline.loss.save') : t('pipeline.loss.confirm')}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
