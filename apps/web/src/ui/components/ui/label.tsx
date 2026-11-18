import type { LabelHTMLAttributes } from 'react';
import { cn } from '@/ui/lib/cn';

export function Label({ className, ...props }: LabelHTMLAttributes<HTMLLabelElement>) {
  return <label className={cn('text-sm font-medium text-text', className)} {...props} />;
}
