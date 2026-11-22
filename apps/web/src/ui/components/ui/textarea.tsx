import { forwardRef, type TextareaHTMLAttributes } from 'react';
import { cn } from '@/ui/lib/cn';
import { FIELD_CLASS } from './field-class';

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, ...props }, ref) => (
    <textarea ref={ref} className={cn(FIELD_CLASS, 'min-h-24 py-2.5', className)} {...props} />
  ),
);
Textarea.displayName = 'Textarea';
