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
  return (
    <Dialog
      open={shown !== null}
      onOpenChange={(open) => {
        if (!open) onDone();
      }}
      title="Contraseña temporal"
      description={
        shown
          ? `Compartila con ${shown.userName} por un canal seguro. No se vuelve a mostrar: al entrar va a tener que elegir una nueva.`
          : undefined
      }
    >
      {shown ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border bg-muted px-4 py-3">
          <code className="break-all font-mono text-base">{shown.password}</code>
          <CopyButton value={shown.password} label="Copiar contraseña" />
        </div>
      ) : null}
      <DialogActions>
        <Button onClick={onDone}>Listo</Button>
      </DialogActions>
    </Dialog>
  );
}
