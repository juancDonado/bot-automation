import { cn } from '@/ui/lib/cn';

/** Shared look of every text control: Input, Textarea and native <select>. */
export const FIELD_CLASS =
  'w-full rounded-md border border-input bg-card px-3 text-sm text-foreground shadow-card transition-colors placeholder:text-muted-foreground/80 hover:border-muted-foreground/40 disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-60 aria-[invalid=true]:border-destructive';

/** Native <select>: same field look, fixed height. */
export const SELECT_CLASS = cn(FIELD_CLASS, 'h-10 cursor-pointer');
