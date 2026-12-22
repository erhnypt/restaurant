import { formatTRY, parseTRY } from '@sofra/shared';
import { Check, Minus, Plus } from 'lucide-react';
import { Checkbox as RCheckbox, Switch as RSwitch } from 'radix-ui';
import { useState, type ComponentProps, type ReactNode } from 'react';
import { cn } from '../lib/cn';
import { IconButton } from './Button';
import { controlStyles } from './Field';

interface NumberStepperProps {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  /** Erişilebilir ad, ör. "Kişi sayısı". */
  label: string;
  disabled?: boolean;
  id?: string;
}
export function NumberStepper({ value, onChange, min = 0, max = 999, step = 1, label, disabled, id }: NumberStepperProps) {
  const set = (n: number) => onChange(Math.min(max, Math.max(min, Math.round(n * 1000) / 1000)));
  return (
    <div className="inline-flex items-center gap-1">
      <IconButton variant="secondary" label={`${label} azalt`} disabled={disabled || value <= min} onClick={() => set(value - step)}>
        <Minus className="size-4" />
      </IconButton>
      <input
        id={id}
        aria-label={label}
        inputMode="decimal"
        disabled={disabled}
        className={cn(controlStyles, 'num w-16 px-1 text-center')}
        value={String(value)}
        onChange={(e) => {
          const n = Number(e.target.value.replace(',', '.'));
          if (Number.isFinite(n)) set(n);
        }}
      />
      <IconButton variant="secondary" label={`${label} artır`} disabled={disabled || value >= max} onClick={() => set(value + step)}>
        <Plus className="size-4" />
      </IconButton>
    </div>
  );
}

type MoneyInputProps = Omit<ComponentProps<'input'>, 'value' | 'onChange'> & {
  /** Kuruş; boş/geçersiz girişte null. */
  value: number | null;
  onChange: (kurus: number | null) => void;
};
const plain = (kurus: number | null) => (kurus === null ? '' : (kurus / 100).toFixed(2).replace('.', ','));

export function MoneyInput({ value, onChange, className, onBlur, ...rest }: MoneyInputProps) {
  const [text, setText] = useState(() => plain(value));
  const [last, setLast] = useState(value);
  if (value !== last) {
    setLast(value);
    if (parseTRY(text) !== value) setText(plain(value));
  }
  return (
    <span className="relative block">
      <input
        {...rest}
        inputMode="decimal"
        className={cn(controlStyles, 'num pr-9 text-right', className)}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          const next = parseTRY(e.target.value);
          setLast(next);
          onChange(next);
        }}
        onBlur={(e) => {
          if (value !== null) setText(plain(value));
          onBlur?.(e);
        }}
        title={value === null ? undefined : formatTRY(value)}
      />
      <span aria-hidden className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-muted">₺</span>
    </span>
  );
}

export function Switch({ checked, onCheckedChange, label, description, disabled }: {
  checked: boolean; onCheckedChange: (v: boolean) => void; label: ReactNode; description?: ReactNode; disabled?: boolean;
}) {
  return (
    <label className="flex min-h-11 items-center justify-between gap-4">
      <span>
        <span className="block font-semibold">{label}</span>
        {description && <span className="block text-13 text-muted">{description}</span>}
      </span>
      <RSwitch.Root
        checked={checked}
        onCheckedChange={onCheckedChange}
        disabled={disabled}
        className="relative h-6 w-11 shrink-0 rounded-full border border-line-strong bg-surface-2 data-[state=checked]:border-primary data-[state=checked]:bg-primary disabled:opacity-50"
      >
        <RSwitch.Thumb className="block size-4 translate-x-1 rounded-full bg-muted transition-transform data-[state=checked]:translate-x-6 data-[state=checked]:bg-on-primary" />
      </RSwitch.Root>
    </label>
  );
}

export function Checkbox({ checked, onCheckedChange, children, disabled, invalid }: {
  checked: boolean; onCheckedChange: (v: boolean) => void; children: ReactNode; disabled?: boolean; invalid?: boolean;
}) {
  return (
    <label className="flex min-h-11 items-center gap-3">
      <RCheckbox.Root
        checked={checked}
        onCheckedChange={(v) => onCheckedChange(v === true)}
        disabled={disabled}
        aria-invalid={invalid || undefined}
        className="grid size-5 shrink-0 place-items-center rounded border border-line-strong bg-surface aria-invalid:border-danger data-[state=checked]:border-primary data-[state=checked]:bg-primary"
      >
        <RCheckbox.Indicator>
          <Check className="size-3.5 text-on-primary" strokeWidth={3} />
        </RCheckbox.Indicator>
      </RCheckbox.Root>
      <span>{children}</span>
    </label>
  );
}
