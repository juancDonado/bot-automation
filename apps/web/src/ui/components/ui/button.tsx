import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { cn } from '@/ui/lib/cn';

const BASE =
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors disabled:pointer-events-none disabled:opacity-50';

/** Fintech kit buttons: solid black primary, white outline, grey secondary, bare ghost, red danger. */
const VARIANTS = {
  primary: 'bg-primary text-primary-foreground shadow-card hover:bg-primary/90',
  outline: 'border border-input bg-card text-foreground shadow-card hover:bg-muted',
  secondary: 'bg-secondary text-secondary-foreground hover:bg-accent',
  ghost: 'text-muted-foreground hover:bg-accent hover:text-foreground',
  danger: 'bg-destructive text-destructive-foreground shadow-card hover:bg-destructive/90',
} as const;

const SIZES = { md: 'h-10 px-4', sm: 'h-8 px-3 text-xs', icon: 'h-10 w-10' } as const;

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
