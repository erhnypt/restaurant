import { formatTRY, parseTRY } from '@sofra/shared';
import { Check, Minus, Plus } from 'lucide-react';
import { Checkbox as RCheckbox, Switch as RSwitch } from 'radix-ui';
import { useState, type ComponentProps, type ReactNode } from 'react';
import { cn } from '../lib/cn';
import { IconButton } from './Button';
import { controlStyles } from './Field';

type QtyInputProps = Omit<ComponentProps<'input'>, 'value' | 'onChange'> & {
  /** Boş/geçersiz girişte null. */
  value: number | null;
  onChange: (value: number | null) => void;
};
/** "0,25" → 0.25; en çok 3 ondalık (API sınırı). */
function parseQty(text: string, decimals = 3): number | null {
  const s = text.trim().replace(',', '.');
  if (!/^\d{1,7}(\.\d*)?$/.test(s)) return null;
  return (s.split('.')[1]?.length ?? 0) <= decimals && (decimals > 0 || !s.includes('.')) ? Number(s) : null;
}
const plainQty = (v: number | null) => (v === null ? '' : String(v).replace('.', ','));

/** Ondalıklı miktar girişi; yazarken metin korunur ("0," silinmez). */
export function QtyInput({ value, onChange, className, ...rest }: QtyInputProps) {
  const [text, setText] = useState(() => plainQty(value));
  const [last, setLast] = useState(value);
  if (value !== last) {
    setLast(value);
    if (parseQty(text) !== value) setText(plainQty(value));
  }
  return (
    <input
      {...rest}
      inputMode="decimal"
      className={cn(controlStyles, 'num text-right', className)}
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        const next = parseQty(e.target.value);
        setLast(next);
        onChange(next);
      }}
    />
  );
}

interface NumberStepperProps {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  /** İzin verilen ondalık basamak; varsayılan tam sayı. */
  decimals?: 0 | 1 | 2 | 3;
  /** Erişilebilir ad, ör. "Kişi sayısı". */
  label: string;
  disabled?: boolean;
  id?: string;
}
/**
 * Yazılan metin odak çıkana kadar korunur: aralık içindeki her geçerli değer hemen bildirilir,
 * aralık dışı veya yarım giriş odak çıkınca / Enter'da sınıra çekilir.
 */
export function NumberStepper({ value, onChange, min = 0, max = 999, step = 1, decimals = 0, label, disabled, id }: NumberStepperProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const set = (n: number) => {
    setDraft(null);
    onChange(Math.min(max, Math.max(min, Number(n.toFixed(decimals)))));
  };
  const commit = () => {
    if (draft === null) return;
    const n = parseQty(draft, decimals);
    if (n === null) setDraft(null);
    else set(n);
  };
  return (
    <div className="inline-flex h-11 items-center rounded-full border border-line bg-surface-2">
      <IconButton label={`${label} azalt`} disabled={disabled || value <= min} onClick={() => set(value - step)}>
        <Minus className="size-4" />
      </IconButton>
      <input
        id={id}
        aria-label={label}
        inputMode={decimals ? 'decimal' : 'numeric'}
        disabled={disabled}
        className="num h-full w-14 min-w-0 rounded-inner bg-transparent px-1 text-center text-[1rem] font-bold text-text"
        value={draft ?? plainQty(value)}
        onChange={(e) => {
          setDraft(e.target.value);
          const n = parseQty(e.target.value, decimals);
          if (n !== null && n >= min && n <= max) onChange(n);
        }}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && commit()}
      />
      <IconButton label={`${label} artır`} disabled={disabled || value >= max} onClick={() => set(value + step)}>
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

export function Switch({ checked, onCheckedChange, label, description, disabled, hideLabel }: {
  checked: boolean; onCheckedChange: (v: boolean) => void; label: ReactNode; description?: ReactNode; disabled?: boolean;
  /** Etiket yalnızca ekran okuyucuya; anahtar tek başına görünür. */
  hideLabel?: boolean;
}) {
  return (
    <label className={cn('flex min-h-11 items-center gap-4', hideLabel ? 'justify-center' : 'justify-between')}>
      <span className={hideLabel ? 'sr-only' : undefined}>
        <span className="block font-semibold">{label}</span>
        {description && <span className="block text-13 text-muted">{description}</span>}
      </span>
      <RSwitch.Root
        checked={checked}
        onCheckedChange={onCheckedChange}
        disabled={disabled}
        className="hit h-[26px] w-11 shrink-0 rounded-full border border-line-strong bg-surface-3 data-[state=checked]:border-transparent data-[state=checked]:bg-mint-strong data-[state=checked]:bg-linear-to-r data-[state=checked]:from-mint data-[state=checked]:to-mint-strong disabled:opacity-50"
      >
        <RSwitch.Thumb className="block size-[22px] translate-x-px rounded-full bg-muted transition-transform data-[state=checked]:translate-x-[19px] data-[state=checked]:bg-white data-[state=checked]:shadow-tile" />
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
        className="hit grid size-5 shrink-0 place-items-center rounded-[6px] border border-line-strong bg-surface-3 aria-invalid:border-danger data-[state=checked]:border-accent-text data-[state=checked]:bg-primary"
      >
        <RCheckbox.Indicator>
          <Check className="size-3.5 text-on-primary" strokeWidth={3} />
        </RCheckbox.Indicator>
      </RCheckbox.Root>
      <span>{children}</span>
    </label>
  );
}
