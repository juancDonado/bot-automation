import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { cn } from '@/ui/lib/cn';

const BASE =
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-colors disabled:pointer-events-none disabled:opacity-50';

const VARIANTS = {
  primary: 'bg-accent text-white hover:opacity-90',
  outline: 'border bg-transparent text-text hover:bg-line/40',
  ghost: 'text-muted hover:bg-line/40 hover:text-text',
  danger: 'bg-bad text-white hover:opacity-90',
} as const;

const SIZES = { md: 'h-10 px-4', sm: 'h-8 px-3 text-xs', icon: 'h-9 w-9' } as const;

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof VARIANTS;
  size?: keyof typeof SIZES;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', type = 'button', ...props }, ref) => (
    <button ref={ref} type={type} className={cn(BASE, VARIANTS[variant], SIZES[size], className)} {...props} />
  ),
);
Button.displayName = 'Button';
