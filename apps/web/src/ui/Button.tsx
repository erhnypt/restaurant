import { cva, type VariantProps } from 'class-variance-authority';
import { LoaderCircle } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '../lib/cn';

export const buttonStyles = cva(
  'inline-flex shrink-0 items-center justify-center gap-2 rounded-full border font-semibold whitespace-nowrap select-none transition disabled:opacity-50 aria-disabled:opacity-50',
  {
    variants: {
      variant: {
        primary: 'border-transparent bg-primary bg-linear-to-br from-peach to-peach-strong text-on-primary shadow-accent hover:brightness-105',
        secondary: 'border-line bg-surface-2 text-text hover:bg-surface-3',
        ghost: 'border-transparent bg-transparent text-text hover:bg-surface-2',
        danger: 'border-transparent bg-danger-fill text-on-danger hover:brightness-110',
        dangerOutline: 'border-line bg-surface-2 text-danger hover:bg-surface-3',
        /** `dark` ve `white` dolu kartların (Tile) üstü içindir. */
        dark: 'border-transparent bg-ink-dark text-white hover:brightness-125',
        white: 'border-transparent bg-white text-ink-navy hover:brightness-95',
      },
      size: { md: 'min-h-11 px-4.5 text-sm', lg: 'min-h-[50px] px-6 text-base' },
    },
    defaultVariants: { variant: 'secondary', size: 'md' },
  },
);

export type ButtonProps = ComponentProps<'button'> & VariantProps<typeof buttonStyles> & { loading?: boolean; icon?: ReactNode };

export function Button({ variant, size, loading, icon, className, children, disabled, type = 'button', ...rest }: ButtonProps) {
  return (
    <button type={type} className={cn(buttonStyles({ variant, size }), className)} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {loading ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : icon}
      {children}
    </button>
  );
}

export type IconButtonProps = Omit<ButtonProps, 'icon' | 'children' | 'aria-label'> & { label: string; children: ReactNode };

/** Yalnızca ikonlu düğme; `label` zorunlu (erişilebilir ad + ipucu). */
export function IconButton({ label, className, children, variant = 'ghost', ...rest }: IconButtonProps) {
  return (
    <Button variant={variant} aria-label={label} title={label} className={cn('size-11 px-0', className)} {...rest}>
      {children}
    </Button>
  );
}
