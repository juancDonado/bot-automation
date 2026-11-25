import { useTranslation } from 'react-i18next';
import { Button } from './ui/button';

/** Shown while a screen waits for its data. */
export function LoadingState({ label }: { label: string }) {
  return (
    <p role="status" className="animate-pulse py-10 text-center text-sm text-muted-foreground">
      {label}
    </p>
  );
}

/** Shown when a screen could not load its data; always offers to try again. */
export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <div role="alert" className="grid justify-items-center gap-3 py-10 text-center">
      <p className="text-sm text-muted-foreground">{message}</p>
      <Button variant="outline" onClick={onRetry}>
        {t('common.retry')}
      </Button>
    </div>
  );
}

/** Shown when there is nothing to list yet. */
export function EmptyState({ message }: { message: string }) {
  return <p className="py-10 text-center text-sm text-muted-foreground">{message}</p>;
}
