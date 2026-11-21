import type { LabelHTMLAttributes } from 'react';
import { cn } from '@/ui/lib/cn';

export function Label({ className, ...props }: LabelHTMLAttributes<HTMLLabelElement>) {
  return <label className={cn('text-xs text-muted', className)} {...props} />;
}
