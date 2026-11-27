import { useTranslation } from 'react-i18next';
import type { ConversationSummaryView } from '@/domain/conversation';
import { Button } from '@/ui/components/ui/button';
import { formatDateTime, formatRelative } from '@/ui/lib/format';
import { PanelSection } from './panel-section';

interface SummaryCardProps {
  summary: ConversationSummaryView | null;
  busy: boolean;
  error: string | null;
  onSummarize: () => void;
}

/** The AI summary in the details panel (made on hand-off or asked for), with the button to refresh it. */
export function SummaryCard({ summary, busy, error, onSummarize }: SummaryCardProps) {
  const { t } = useTranslation();
  const origin = summary
    ? summary.trigger === 'HANDOFF'
      ? t('conversations.summary.onHandoff')
      : t('conversations.summary.requestedBy', {
          name: summary.requestedByName ?? t('conversations.summary.someone'),
        })
    : null;

  return (
    <PanelSection
      title={t('conversations.summary.title')}
      action={
        <Button size="sm" variant="outline" disabled={busy} onClick={onSummarize}>
          {busy
            ? t('conversations.summary.summarizing')
            : summary
              ? t('conversations.summary.summarize')
              : t('conversations.summary.summarizeAi')}
        </Button>
      }
    >
      {summary ? (
        <>
          <p className="text-xs text-muted-foreground">
            {origin} · <time title={formatDateTime(summary.at)}>{formatRelative(summary.at, new Date())}</time>
          </p>
          <p className="mt-1 whitespace-pre-line text-foreground">{summary.text}</p>
        </>
      ) : (
        <p className="text-muted-foreground">{t('conversations.summary.none')}</p>
      )}
      {error ? (
        <p role="alert" className="mt-1.5 text-destructive">
          {error}
        </p>
      ) : null}
    </PanelSection>
  );
}
