import { Send } from 'lucide-react';
import { useState, type KeyboardEvent } from 'react';
import { replyWindowLabel } from '@/domain/conversation';
import { Button } from '@/ui/components/ui/button';
import { Textarea } from '@/ui/components/ui/textarea';
import { cn } from '@/ui/lib/cn';

const MAX_LENGTH = 4096;
const NEVER_WROTE =
  'El cliente todavía no escribió: Meta no permite iniciar la conversación desde acá, hay que esperar su mensaje.';
const WINDOW_CLOSED =
  'Pasaron más de 24 h desde el último mensaje del cliente: Meta no permite escribirle hasta que vuelva a escribir.';

interface ReplyBoxProps {
  replyWindowEndsAt: Date | null;
  sending: boolean;
  error: string | null;
  /** Why the box is locked (someone else attends it); the draft is kept. */
  blockedReason?: string | null;
  /** Resolves true when the message was accepted (the box is cleared then). */
  onSend: (text: string) => Promise<boolean>;
}

/** Where the agent writes to the customer: Enter sends, Shift+Enter adds a line. */
export function ReplyBox({ replyWindowEndsAt, sending, error, blockedReason = null, onSend }: ReplyBoxProps) {
  const [text, setText] = useState('');
  const window = replyWindowLabel(replyWindowEndsAt, new Date());
  const writable = window.open && blockedReason === null;
  const canSend = writable && !sending && text.trim().length > 0;

  const send = async () => {
    if (!canSend) return;
    if (await onSend(text.trim())) setText('');
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void send();
    }
  };

  return (
    <div className="grid gap-2 border-t bg-card px-[18px] py-3">
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <div className="flex items-end gap-2">
        <Textarea
          aria-label="Respuesta"
          placeholder={window.open ? 'Escribí tu respuesta…' : 'Ventana cerrada'}
          className="min-h-11 flex-1 resize-none"
          rows={2}
          maxLength={MAX_LENGTH}
          disabled={!writable}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={onKeyDown}
        />
        <Button disabled={!canSend} onClick={() => void send()}>
          <Send className="h-4 w-4" aria-hidden />
          Enviar
        </Button>
      </div>
      <p className={cn('text-xs', window.urgent ? 'text-warning' : 'text-muted-foreground')}>
        {blockedReason ??
          (window.open ? `Ventana abierta · ${window.text}` : replyWindowEndsAt === null ? NEVER_WROTE : WINDOW_CLOSED)}
      </p>
    </div>
  );
}
