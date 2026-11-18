import { CopyButton } from '@/ui/components/copy-button';

function Row({ label, value, copyLabel }: { label: string; value: string; copyLabel: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="min-w-0">
        <p className="text-xs text-muted">{label}</p>
        <p className="break-all font-mono text-xs">{value}</p>
      </div>
      <CopyButton value={value} label={copyLabel} />
    </div>
  );
}

/** What the owner pastes in the webhook settings of the Meta app to start receiving messages. */
export function WebhookSetup({ webhook }: { webhook: { callbackUrl: string; verifyToken: string } }) {
  return (
    <div className="grid gap-3 rounded-lg border border-dashed p-4">
      <div>
        <h3 className="text-sm font-medium">Configurar el webhook en Meta</h3>
        <p className="text-xs text-muted">
          En tu app de Meta, pegá estos dos valores en la configuración del webhook y suscribite a los mensajes.
        </p>
      </div>
      <Row label="URL de callback" value={webhook.callbackUrl} copyLabel="Copiar URL de callback" />
      <Row label="Token de verificación" value={webhook.verifyToken} copyLabel="Copiar token de verificación" />
    </div>
  );
}
