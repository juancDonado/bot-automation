import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Field } from './field';
import { Button } from './ui/button';
import { Dialog, DialogActions } from './ui/dialog';
import { Input } from './ui/input';

interface ConfirmByTypingDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  /** What will happen; the person must read it before typing. */
  description: ReactNode;
  /** Text that has to be typed exactly (case and accents included). */
  expected: string;
  confirmLabel: string;
  onConfirm: () => void;
  pending?: boolean;
  /** Message of a failed attempt. */
  error?: string | null;
}

/** Strong confirmation for actions that hurt if done by mistake (deactivating a company). */
export function ConfirmByTypingDialog(props: ConfirmByTypingDialogProps) {
  const { open, onOpenChange, title, description, expected, confirmLabel, onConfirm, pending, error } = props;
  const { t } = useTranslation();
  const [typed, setTyped] = useState('');
  const matches = typed === expected;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setTyped('');
        onOpenChange(next);
      }}
      title={title}
      description={description}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (matches && !pending) onConfirm();
        }}
      >
        <Field label={t('common.typeToConfirm', { text: expected })} error={error ?? undefined}>
          <Input value={typed} onChange={(event) => setTyped(event.target.value)} autoComplete="off" autoFocus />
        </Field>
        <DialogActions>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" variant="danger" disabled={!matches || pending}>
            {pending ? t('common.oneMoment') : confirmLabel}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
