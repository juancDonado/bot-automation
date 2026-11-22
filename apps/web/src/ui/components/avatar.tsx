import { initials } from '@/ui/lib/format';
import { cn } from '@/ui/lib/cn';

/** Round black badge with the initials of a person (decorative: the name is always next to it). */
export function Avatar({ name, className }: { name: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        'grid h-8 w-8 flex-none place-items-center rounded-full bg-primary text-xs font-semibold text-primary-foreground',
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}
