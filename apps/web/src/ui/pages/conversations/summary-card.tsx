import { Sparkles } from 'lucide-react';
import { useId } from 'react';
import type { ConversationSummaryView } from '@/domain/conversation';
import { Button } from '@/ui/components/ui/button';
import { formatDateTime, formatRelative } from '@/ui/lib/format';

interface SummaryCardProps {
  summary: ConversationSummaryView | null;
  busy: boolean;
  error: string | null;
  onSummarize: () => void;
}

/** The AI summary above the chat (made on hand-off or asked for), with the button to refresh it. */
export function SummaryCard({ summary, busy, error, onSummarize }: SummaryCardProps) {
  const titleId = useId();
  const origin = summary
    ? summary.trigger === 'HANDOFF'
      ? 'al derivar'
      : `pedido por ${summary.requestedByName ?? 'alguien del equipo'}`
    : null;

  return (
    <section aria-labelledby={titleId} className="border-b bg-muted px-[18px] py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex flex-wrap items-center gap-x-1.5 text-sm">
          <Sparkles className="h-3.5 w-3.5" aria-hidden />
          <span id={titleId} className="font-semibold">
            Resumen
          </span>
          {summary ? (
            <span className="text-muted-foreground">
              · {origin} · <time title={formatDateTime(summary.at)}>{formatRelative(summary.at, new Date())}</time>
            </span>
          ) : null}
        </p>
        <Button size="sm" variant="outline" disabled={busy} onClick={onSummarize}>
          {busy ? 'Resumiendo…' : summary ? 'Resumir' : 'Resumir con IA'}
        </Button>
      </div>
      {summary ? <p className="mt-1.5 whitespace-pre-line text-sm text-foreground">{summary.text}</p> : null}
      {error ? (
        <p role="alert" className="mt-1.5 text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </section>
  );
}
