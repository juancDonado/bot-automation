import { useTranslation } from 'react-i18next';
import { CopyButton } from '@/ui/components/copy-button';
import { Button } from '@/ui/components/ui/button';
import { Dialog, DialogActions } from '@/ui/components/ui/dialog';

interface TemporaryPasswordDialogProps {
  /** Who it is for, and the password; null when there is nothing to show. */
  shown: { readonly userName: string; readonly password: string } | null;
  /** Called on close: the password is discarded and cannot be seen again. */
  onDone: () => void;
}

export function TemporaryPasswordDialog({ shown, onDone }: TemporaryPasswordDialogProps) {
  const { t } = useTranslation();
  return (
    <Dialog
      open={shown !== null}
      onOpenChange={(open) => {
        if (!open) onDone();
      }}
      title={t('users.temporary.title')}
      description={shown ? t('users.temporary.description', { name: shown.userName }) : undefined}
    >
      {shown ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border bg-muted px-4 py-3">
          <code className="break-all font-mono text-base">{shown.password}</code>
          <CopyButton value={shown.password} label={t('users.temporary.copy')} />
        </div>
      ) : null}
      <DialogActions>
        <Button onClick={onDone}>{t('users.temporary.done')}</Button>
      </DialogActions>
    </Dialog>
  );
}
