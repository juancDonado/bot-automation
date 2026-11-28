import { Bot } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { TagColor } from '@/domain/tag';
import { cn } from '@/ui/lib/cn';
import { TAG_TONES } from '@/ui/lib/tag-colors';

interface TagChipProps {
  name: string;
  color: TagColor;
  /** The bot put it on the conversation (auto-tagging): a small bot icon says so. */
  byBot?: boolean;
  className?: string;
}

export function TagChip({ name, color, byBot = false, className }: TagChipProps) {
  const { t } = useTranslation();
  return (
    <span
      className={cn(
        'inline-flex max-w-[10rem] items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium',
        TAG_TONES[color],
        className,
      )}
    >
      {byBot ? <Bot className="h-3 w-3 shrink-0" role="img" aria-label={t('tags.byBot')} focusable="false" /> : null}
      <span className="truncate">{name}</span>
    </span>
  );
}
