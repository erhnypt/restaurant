import { useState, type ComponentProps } from 'react';
import { cn } from '../../lib/cn';
import { controlStyles } from '../../ui';

type Props = Omit<ComponentProps<'input'>, 'value' | 'onChange'> & {
  /** Boş/geçersiz girişte null. */
  value: number | null;
  onChange: (value: number | null) => void;
};

/** "0,25" → 0.25; en çok 3 ondalık. */
export function parseQty(text: string): number | null {
  const s = text.trim().replace(',', '.');
  return /^\d{1,7}(\.\d{0,3})?$/.test(s) ? Number(s) : null;
}
const plain = (v: number | null) => (v === null ? '' : String(v).replace('.', ','));

/** Ondalıklı miktar girişi; yazarken metin korunur. */
export function QtyInput({ value, onChange, className, ...rest }: Props) {
  const [text, setText] = useState(() => plain(value));
  const [last, setLast] = useState(value);
  if (value !== last) {
    setLast(value);
    if (parseQty(text) !== value) setText(plain(value));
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
