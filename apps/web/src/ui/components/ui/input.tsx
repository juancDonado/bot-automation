import { forwardRef, type InputHTMLAttributes } from 'react';
import { cn } from '@/ui/lib/cn';
import { FIELD_CLASS } from './field-class';

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => <input ref={ref} className={cn(FIELD_CLASS, 'h-10', className)} {...props} />,
);
Input.displayName = 'Input';
