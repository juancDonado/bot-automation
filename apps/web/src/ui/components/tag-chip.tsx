import type { TagColor } from '@/domain/tag';
import { cn } from '@/ui/lib/cn';
import { TAG_TONES } from '@/ui/lib/tag-colors';

export function TagChip({ name, color, className }: { name: string; color: TagColor; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex max-w-[10rem] items-center truncate rounded-full px-2 py-0.5 text-xs font-medium',
        TAG_TONES[color],
        className,
      )}
    >
      {name}
    </span>
  );
}
