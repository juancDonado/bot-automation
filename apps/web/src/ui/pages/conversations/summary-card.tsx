import { RefreshCw, Sparkles } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ConversationSummaryView } from '@/domain/conversation';
import { Button } from '@/ui/components/ui/button';
import { cn } from '@/ui/lib/cn';
import { formatDateTime, formatRelative } from '@/ui/lib/format';

/** Longer than this, the summary starts folded to four lines. */
const FOLD_FROM_CHARS = 220;

interface SummaryCardProps {
  summary: ConversationSummaryView | null;
  busy: boolean;
  error: string | null;
  onSummarize: () => void;
}

/** The AI summary (made on hand-off or asked for): four lines and "Ver más", with a button to redo it. */
export function SummaryCard({ summary, busy, error, onSummarize }: SummaryCardProps) {
  const { t } = useTranslation();
  const titleId = useId();
  const [expanded, setExpanded] = useState(false);
  const origin = summary
    ? summary.trigger === 'HANDOFF'
      ? t('conversations.summary.onHandoff')
      : t('conversations.summary.requestedBy', {
          name: summary.requestedByName ?? t('conversations.summary.someone'),
        })
    : null;
  const foldable = (summary?.text.length ?? 0) > FOLD_FROM_CHARS;
  const label = busy
    ? t('conversations.summary.summarizing')
    : summary
      ? t('conversations.summary.summarize')
      : t('conversations.summary.summarizeAi');

  return (
    <section aria-labelledby={titleId}>
      <div className="flex min-h-7 items-center justify-between gap-2">
        <h3 id={titleId} className="flex items-center gap-1.5 font-semibold">
          <Sparkles className="h-3.5 w-3.5" aria-hidden />
          {t('conversations.summary.title')}
        </h3>
        {summary ? (
          <button
            type="button"
            aria-label={label}
            title={label}
            disabled={busy}
            onClick={onSummarize}
            className="rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-60"
          >
            <RefreshCw className={cn('h-3.5 w-3.5', busy && 'animate-spin')} aria-hidden />
          </button>
        ) : null}
      </div>
      {summary ? (
        <>
          <p className="text-xs text-muted-foreground">
            {origin} · <time title={formatDateTime(summary.at)}>{formatRelative(summary.at, new Date())}</time>
          </p>
          <p className={cn('mt-1 whitespace-pre-line', foldable && !expanded && 'line-clamp-4')}>{summary.text}</p>
          {foldable ? (
            <button
              type="button"
              aria-expanded={expanded}
              className="mt-0.5 text-xs font-medium text-info hover:underline"
              onClick={() => setExpanded(!expanded)}
            >
              {expanded ? t('conversations.summary.less') : t('conversations.summary.more')}
            </button>
          ) : null}
        </>
      ) : (
        <Button size="sm" variant="outline" className="mt-1" disabled={busy} onClick={onSummarize}>
          {label}
        </Button>
      )}
      {error ? (
        <p role="alert" className="mt-1.5 text-destructive">
          {error}
        </p>
      ) : null}
    </section>
  );
}
