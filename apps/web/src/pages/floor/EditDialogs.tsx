import type { FloorTable, Section } from '@sofra/shared';
import { useState } from 'react';
import { api, ApiError } from '../../lib/api';
import { errorMessage } from '../../lib/queryClient';
import { qk } from '../../lib/queryKeys';
import { useApiMutation } from '../../lib/useApiMutation';
import { Button, Dialog, Field, FormError, Input, NumberStepper, Select } from '../../ui';

const invalidate = [qk.floor(), qk.sections(), qk.tables()];

export function SectionDialog({ section, onClose, onSaved }: { section: Section | 'new'; onClose: () => void; onSaved: (id: string) => void }) {
  const existing = section === 'new' ? null : section;
  const [name, setName] = useState(existing?.name ?? '');
  const save = useApiMutation({
    mutationFn: (body: { name: string }) => (existing ? api.patch<Section>(`/sections/${existing.id}`, body) : api.post<Section>('/sections', body)),
    invalidate,
    successMessage: 'Bölüm kaydedildi.',
    onSuccess: (s) => { onSaved(s.id); onClose(); },
  });
  const remove = useApiMutation({
    mutationFn: () => api.delete(`/sections/${existing!.id}`),
    invalidate,
    successMessage: 'Bölüm silindi.',
    onSuccess: onClose,
  });
  return (
    <Dialog
      open
      onOpenChange={onClose}
      title={existing ? 'Bölümü düzenle' : 'Yeni bölüm'}
      footer={
        <>
          {existing && <Button variant="dangerOutline" className="mr-auto" loading={remove.isPending} onClick={() => remove.mutate()}>Sil</Button>}
          <Button onClick={onClose}>Vazgeç</Button>
          <Button variant="primary" disabled={!name.trim()} loading={save.isPending} onClick={() => save.mutate({ name: name.trim() })}>Kaydet</Button>
        </>
      }
    >
      <Field label="Bölüm adı" hint="Ör. Salon, Teras, Bahçe"><Input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} autoFocus /></Field>
    </Dialog>
  );
}

const SHAPES = [{ value: 'square', label: 'Kare' }, { value: 'round', label: 'Yuvarlak' }, { value: 'rect', label: 'Dikdörtgen' }];

export function TableDialog({ table, sections, sectionId, tables, onClose }: {
  table: FloorTable | 'new'; sections: Section[]; sectionId: string; tables: FloorTable[]; onClose: () => void;
}) {
  const existing = table === 'new' ? null : table;
  const nextLabel = () => {
    let n = tables.length + 1;
    while (tables.some((t) => t.label === `M${n}`)) n++;
    return `M${n}`;
  };
  const [label, setLabel] = useState(existing?.label ?? nextLabel);
  const [seats, setSeats] = useState(existing?.seats ?? 4);
  const [shape, setShape] = useState<FloorTable['shape']>(existing?.shape ?? 'square');
  const [section, setSection] = useState(existing?.sectionId ?? sectionId);
  const [error, setError] = useState<{ label?: string; root?: string }>({});
  const [x, setX] = useState(existing?.x ?? 0);
  const [y, setY] = useState(existing?.y ?? 0);

  /** Bölümdeki ilk boş yer (4 birimlik adımlarla). */
  const spot = () => {
    const mine = tables.filter((t) => t.sectionId === section);
    for (let i = 0; ; i++) {
      const p = { x: (i % 5) * 3, y: Math.floor(i / 5) * 3 };
      if (!mine.some((t) => p.x < t.x + t.w && p.x + 2 > t.x && p.y < t.y + t.h && p.y + 2 > t.y)) return p;
    }
  };
  const save = useApiMutation({
    silent: true,
    mutationFn: (body: Record<string, unknown>) => (existing ? api.patch(`/tables/${existing.id}`, body) : api.post('/tables', body)),
    invalidate,
    successMessage: 'Masa kaydedildi.',
    onSuccess: onClose,
  });
  const remove = useApiMutation({
    mutationFn: () => api.delete(`/tables/${existing!.id}`),
    invalidate,
    successMessage: 'Masa kaldırıldı.',
    onSuccess: onClose,
  });
  const submit = () => {
    setError({});
    save.mutate(
      { label: label.trim(), seats, shape, sectionId: section, w: shape === 'rect' ? 3 : 2, h: 2, ...(existing ? { x, y } : spot()) },
      { onError: (e) => setError(e instanceof ApiError && e.code === 'TABLE_LABEL_TAKEN' ? { label: e.message } : { root: errorMessage(e) }) },
    );
  };
  return (
    <Dialog
      open
      onOpenChange={onClose}
      title={existing ? `Masa ${existing.label}` : 'Yeni masa'}
      footer={
        <>
          {existing && <Button variant="dangerOutline" className="mr-auto" loading={remove.isPending} onClick={() => remove.mutate()}>Kaldır</Button>}
          <Button onClick={onClose}>Vazgeç</Button>
          <Button variant="primary" disabled={!label.trim()} loading={save.isPending} onClick={submit}>Kaydet</Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label="Masa adı" error={error.label}><Input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={20} /></Field>
        <div className="flex items-center justify-between gap-3"><span className="font-semibold">Koltuk</span><NumberStepper label="Koltuk sayısı" value={seats} min={1} max={50} onChange={setSeats} /></div>
        <Field label="Şekil"><Select value={shape} onChange={(e) => setShape(e.target.value as FloorTable['shape'])} options={SHAPES} /></Field>
        <Field label="Bölüm"><Select value={section} onChange={(e) => setSection(e.target.value)} options={sections.map((s) => ({ value: s.id, label: s.name }))} /></Field>
        {existing && (
          <div className="flex flex-wrap items-center gap-4">
            <span className="font-semibold">Konum</span>
            <span className="flex items-center gap-2">Sütun <NumberStepper label="Sütun" value={x} min={0} max={200} onChange={setX} /></span>
            <span className="flex items-center gap-2">Satır <NumberStepper label="Satır" value={y} min={0} max={200} onChange={setY} /></span>
          </div>
        )}
        <FormError>{error.root}</FormError>
      </div>
    </Dialog>
  );
}
