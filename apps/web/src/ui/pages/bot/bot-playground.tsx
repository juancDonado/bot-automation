import { useMutation } from '@tanstack/react-query';
import { RotateCcw, Send } from 'lucide-react';
import { useId, useState, type KeyboardEvent } from 'react';
import { ApiError } from '@/application/errors';
import type { PlaygroundAction, PlaygroundTurn } from '@/application/ports/bot-playground.port';
import { Button } from '@/ui/components/ui/button';
import { Card } from '@/ui/components/ui/card';
import { Textarea } from '@/ui/components/ui/textarea';
import { cn } from '@/ui/lib/cn';
import { useServices } from '@/ui/services-context';

/** The server keeps the last 19 turns (as the real bot): never send more than that. */
const SENT_TURNS = 19;

type Entry = { kind: 'turn'; turn: PlaygroundTurn } | { kind: 'action'; action: PlaygroundAction };

function actionText(action: PlaygroundAction): string {
  const failed = action.succeeded ? '' : ' (falló)';
  if (!action.simulated) return `Consultó ${action.tool}${failed}`;
  if (action.tool === 'escalate_to_human') return 'Derivaría a un humano (simulado)';
  return `Llamaría a ${action.tool} (simulado)`;
}

/** "Probá tu bot": chats with the company's bot using the prompt being edited. Nothing reaches customers. */
export function BotPlayground({ tenantId, systemPrompt }: { tenantId: string; systemPrompt: string }) {
  const titleId = useId();
  const { botPlayground } = useServices();
  const [entries, setEntries] = useState<Entry[]>([]);
  const [text, setText] = useState('');
  const [promptAtStart, setPromptAtStart] = useState<string | null>(null);
  const history = entries.flatMap((entry) => (entry.kind === 'turn' ? [entry.turn] : []));

  const send = useMutation({
    mutationFn: (message: string) =>
      botPlayground.send(tenantId, { systemPrompt, history: history.slice(-SENT_TURNS), message }),
    onSuccess: (answer, message) => {
      setEntries((current) => [
        ...current,
        { kind: 'turn', turn: { from: 'customer', text: message } },
        ...answer.actions.map((action): Entry => ({ kind: 'action', action })),
        ...(answer.reply ? [{ kind: 'turn', turn: { from: 'bot', text: answer.reply } } as Entry] : []),
      ]);
      setPromptAtStart((current) => current ?? systemPrompt);
    },
    onError: (_error, message) => setText(message),
  });

  const submit = () => {
    const message = text.trim();
    if (!message || send.isPending) return;
    setText('');
    send.mutate(message);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      submit();
    }
  };

  return (
    <Card role="region" aria-labelledby={titleId} className="grid gap-3 p-6">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id={titleId} className="text-base font-semibold">
            Probá tu bot
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Usa el texto del editor, aunque no esté guardado. Nada llega a tus clientes.
          </p>
        </div>
        <Button
          size="sm"
          variant="outline"
          disabled={send.isPending}
          onClick={() => {
            setEntries([]);
            setPromptAtStart(null);
            send.reset();
          }}
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden />
          Reiniciar
        </Button>
      </div>
      {promptAtStart !== null && promptAtStart !== systemPrompt ? (
        <p className="text-xs text-warning">El prompt cambió: reiniciá para probar desde cero.</p>
      ) : null}
      <ol aria-label="Charla de prueba" className="grid max-h-80 gap-2 overflow-y-auto rounded-md bg-muted p-3">
        {entries.map((entry, index) =>
          entry.kind === 'action' ? (
            <li key={index} className="text-center text-xs font-medium text-warning">
              {actionText(entry.action)}
            </li>
          ) : (
            <li key={index} className={cn('flex', entry.turn.from === 'customer' ? 'justify-start' : 'justify-end')}>
              <span
                className={cn(
                  'max-w-[85%] whitespace-pre-wrap rounded-xl px-3 py-2 text-sm',
                  entry.turn.from === 'customer' ? 'border bg-card' : 'bg-bot',
                )}
              >
                {entry.turn.text}
              </span>
            </li>
          ),
        )}
        {send.isPending ? <li className="text-xs text-muted-foreground">escribiendo…</li> : null}
      </ol>
      {send.isError ? (
        <p role="alert" className="text-sm text-destructive">
          {send.error instanceof ApiError && send.error.message ? send.error.message : 'No pudimos probar el bot.'}
        </p>
      ) : null}
      <div className="flex items-end gap-2">
        <Textarea
          aria-label="Mensaje de prueba"
          placeholder="Escribí como si fueras un cliente…"
          className="min-h-11 flex-1 resize-none"
          rows={2}
          maxLength={2000}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={onKeyDown}
        />
        <Button aria-label="Enviar mensaje de prueba" disabled={send.isPending || !text.trim()} onClick={submit}>
          <Send className="h-4 w-4" aria-hidden />
        </Button>
      </div>
    </Card>
  );
}
