import { Search } from 'lucide-react';
import { useId, type ComponentProps, type ReactElement, type ReactNode, cloneElement } from 'react';
import { cn } from '../lib/cn';

export const controlStyles =
  'w-full min-h-[46px] rounded-control border border-line-strong bg-surface-3 px-3.5 text-[1rem] text-text placeholder:text-muted disabled:bg-surface-2 disabled:opacity-70 aria-invalid:border-danger sm:text-sm';

export const Input = ({ className, ...rest }: ComponentProps<'input'>) => <input className={cn(controlStyles, className)} {...rest} />;
export const Textarea = ({ className, ...rest }: ComponentProps<'textarea'>) => (
  <textarea className={cn(controlStyles, 'min-h-24 py-2', className)} {...rest} />
);

interface FieldProps {
  label: ReactNode;
  error?: string;
  hint?: ReactNode;
  optional?: boolean;
  className?: string;
  /** Tek kontrol; id, aria-invalid ve aria-describedby otomatik verilir. */
  children: ReactElement<Record<string, unknown>>;
}

export function Field({ label, error, hint, optional, className, children }: FieldProps) {
  const id = useId();
  const noteId = `${id}-note`;
  return (
    <div className={cn('flex flex-col gap-1', className)}>
      <label htmlFor={id} className="text-13 font-semibold">
        {label}
        {optional && <span className="font-normal text-muted"> (isteğe bağlı)</span>}
      </label>
      {cloneElement(children, { id, 'aria-invalid': error ? true : undefined, 'aria-describedby': error || hint ? noteId : undefined })}
      {(error || hint) && (
        <p id={noteId} className={cn('text-13', error ? 'font-medium text-danger' : 'text-muted')}>
          {error || hint}
        </p>
      )}
    </div>
  );
}

/** Form geneli hata (errors.root). */
export function FormError({ children }: { children?: ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="rounded-control border border-danger px-3 py-2 text-13 font-semibold text-danger">
      {children}
    </p>
  );
}

/** Araç satırı araması: hap, solda ikon. */
export function SearchInput({ className, ...rest }: ComponentProps<'input'>) {
  return (
    <span className={cn('relative block', className)}>
      <Search aria-hidden className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted" />
      <input type="search" className={cn(controlStyles, 'min-h-11 rounded-full pl-11')} {...rest} />
    </span>
  );
}
