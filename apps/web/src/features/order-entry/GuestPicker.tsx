import type { Guest } from '@sofra/shared';
import { useQuery } from '@tanstack/react-query';
import { UserRound, X } from 'lucide-react';
import { useState } from 'react';
import { api } from '../../lib/api';
import { qk } from '../../lib/queryKeys';
import { Field, IconButton, Input } from '../../ui';

export type PickedGuest = Pick<Guest, 'id' | 'name' | 'phone' | 'points'>;

/** Misafir defterinde ad veya telefonla arayıp seçme. */
export function GuestPicker({ value, onChange }: { value: PickedGuest | null; onChange: (guest: PickedGuest | null) => void }) {
  const [text, setText] = useState('');
  const q = text.trim();
  const found = useQuery({
    queryKey: qk.guests('pick', q),
    queryFn: () => api.get<{ data: Guest[] }>('/guests', { q, limit: 6 }),
    enabled: q.length >= 2 && !value,
  });

  if (value) {
    return (
      <div className="flex items-center gap-3 rounded-inner bg-surface-2 px-3.5 py-2">
        <UserRound aria-hidden className="size-4 shrink-0" />
        <p className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{value.name}</span>
          <span className="block text-13 text-muted">{[value.phone, `${value.points} puan`].filter(Boolean).join(' · ')}</span>
        </p>
        <IconButton label="Müşteriyi kaldır" onClick={() => { setText(''); onChange(null); }}><X className="size-4" /></IconButton>
      </div>
    );
  }
  return (
    <div className="space-y-1">
      <Field label="Kayıtlı müşteri" optional>
        <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="Ad veya telefon" maxLength={60} />
      </Field>
      {q.length >= 2 && found.data && (
        found.data.data.length ? (
          <ul aria-label="Bulunan müşteriler" className="divide-y divide-line rounded-inner border border-line">
            {found.data.data.map((g) => (
              <li key={g.id}>
                <button type="button" onClick={() => onChange(g)} className="flex min-h-11 w-full items-center justify-between gap-3 px-3.5 text-left hover:bg-surface-2">
                  <span className="truncate font-semibold">{g.name}</span>
                  <span className="shrink-0 text-13 text-muted">{g.phone ?? ''}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : <p className="text-13 text-muted">Eşleşen müşteri yok.</p>
      )}
    </div>
  );
}
