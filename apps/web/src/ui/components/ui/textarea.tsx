import { forwardRef, type TextareaHTMLAttributes } from 'react';
import { cn } from '@/ui/lib/cn';

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, ...props }, ref) => (
    <textarea
      ref={ref}
      className={cn(
        'min-h-24 w-full rounded-[7px] border bg-bg px-2.5 py-2 text-sm text-text placeholder:text-muted/70 disabled:opacity-50 aria-[invalid=true]:border-bad',
        className,
      )}
      {...props}
    />
  ),
);
Textarea.displayName = 'Textarea';
