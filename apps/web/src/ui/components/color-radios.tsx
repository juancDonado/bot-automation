import { useTranslation } from 'react-i18next';
import { TAG_COLORS, type TagColor } from '@/domain/tag';
import { cn } from '@/ui/lib/cn';
import { TAG_DOTS } from '@/ui/lib/tag-colors';

/** One dot per palette color (tags, pipeline stages); the chosen one is ringed. */
export function ColorRadios({
  value,
  onChange,
  label,
}: {
  value: TagColor;
  onChange: (color: TagColor) => void;
  label?: string;
}) {
  const { t } = useTranslation();
  return (
    <div role="radiogroup" aria-label={label ?? t('conversations.tags.color')} className="flex flex-wrap gap-1.5">
      {TAG_COLORS.map((option) => (
        <button
          key={option}
          type="button"
          role="radio"
          aria-checked={value === option}
          aria-label={t(`conversations.tags.colors.${option}`)}
          onClick={() => onChange(option)}
          className={cn(
            'grid h-7 w-7 place-items-center rounded-full border-2 border-transparent transition-colors',
            value === option && 'border-foreground',
          )}
        >
          <span className={cn('h-4 w-4 rounded-full', TAG_DOTS[option])} aria-hidden />
        </button>
      ))}
    </div>
  );
}
