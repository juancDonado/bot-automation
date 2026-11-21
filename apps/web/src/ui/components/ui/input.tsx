import { forwardRef, type InputHTMLAttributes } from 'react';
import { cn } from '@/ui/lib/cn';

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        'h-10 w-full rounded-[7px] border bg-bg px-2.5 text-sm text-text placeholder:text-muted/70 disabled:opacity-50 aria-[invalid=true]:border-bad',
        className,
      )}
      {...props}
    />
  ),
);
Input.displayName = 'Input';
