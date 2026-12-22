import { ChevronDown } from 'lucide-react';
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn';
import { controlStyles } from './Field';

export type SelectOption = { value: string; label: string; disabled?: boolean };

/** Yerel <select>: mobilde işletim sisteminin seçicisi açılır; react-hook-form `register` ile çalışır. */
export function Select({ options, placeholder, className, ...rest }: ComponentProps<'select'> & { options: SelectOption[]; placeholder?: string }) {
  return (
    <span className={cn('relative block', className)}>
      <select className={cn(controlStyles, 'appearance-none pr-9')} {...rest}>
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value} disabled={o.disabled}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown aria-hidden className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted" />
    </span>
  );
}
