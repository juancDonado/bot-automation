import { CopyButton } from '@/ui/components/copy-button';

function Row({ label, value, copyLabel }: { label: string; value: string; copyLabel: string }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-1">
      <p className="text-xs text-muted-foreground">{label}</p>
      <div className="flex items-center gap-2">
        <p className="min-w-0 flex-1 truncate rounded-md border bg-muted px-3 py-2 font-mono text-xs" title={value}>
          {value}
        </p>
        <CopyButton value={value} label={copyLabel} />
      </div>
    </div>
  );
}

/** What the owner pastes in the webhook settings of the Meta app to start receiving messages. */
export function WebhookSetup({ webhook }: { webhook: { callbackUrl: string; verifyToken: string } }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3 border-t pt-4">
      <div>
        <h3 className="text-sm font-bold">Configurar el webhook en Meta</h3>
        <p className="text-xs text-muted-foreground">
          En tu app de Meta, pegá estos dos valores en la configuración del webhook y suscribite a los mensajes.
        </p>
      </div>
      <Row label="URL de callback" value={webhook.callbackUrl} copyLabel="Copiar URL de callback" />
      <Row label="Token de verificación" value={webhook.verifyToken} copyLabel="Copiar token de verificación" />
    </div>
  );
}
