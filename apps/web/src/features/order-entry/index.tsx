import type { Channel, Check, FloorResponse, Guest, Order } from '@sofra/shared';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { useSession } from '../../app/session';
import { api, ApiError } from '../../lib/api';
import { formatMoney, formatTime } from '../../lib/format';
import { qk } from '../../lib/queryKeys';
import { useApiMutation } from '../../lib/useApiMutation';
import { Button, ConfirmDialog, Drawer, Field, Input, NumberStepper, SegmentedControl, Select, Switch, Textarea } from '../../ui';
import { GuestPicker, type PickedGuest } from './GuestPicker';
import { CHANNEL_META } from './labels';
import { cartTotal, ProductPicker, toItems, type CartLine } from './ProductPicker';

export interface NewOrderDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Önceki siparişi tekrarlama: müşteri ve sepet dolu açılır. */
  initial?: { guest: PickedGuest; lines: CartLine[] };
}

/** Üst çubuk "Yeni → Sipariş" ve ⌘K bunu açar. */
export function NewOrderDrawer({ open, onOpenChange, initial }: NewOrderDrawerProps) {
  const { can, canWrite } = useSession();
  const [channel, setChannel] = useState<Channel>(can('floor.read') && !initial ? 'dine_in' : 'takeaway');
  const [tableId, setTableId] = useState('');
  const [partySize, setPartySize] = useState(2);
  const [name, setName] = useState(initial?.guest.name ?? '');
  const [phone, setPhone] = useState(initial?.guest.phone ?? '');
  const [guest, setGuest] = useState<PickedGuest | null>(initial?.guest ?? null);
  const [save, setSave] = useState(false);
  const [address, setAddress] = useState('');
  const [note, setNote] = useState('');
  const [rush, setRush] = useState(false);
  const [lines, setLines] = useState<CartLine[]>(initial?.lines ?? []);
  const [error, setError] = useState<string | null>(null);
  /** Açılıp siparişi yazılamayan adisyon: yeniden denemede ikinci kez açılmaz. */
  const [opened, setOpened] = useState<{ id: string; key: string } | null>(null);
  const [reserved, setReserved] = useState<string | null>(null);

  const floor = useQuery({ queryKey: qk.floor(), queryFn: () => api.get<FloorResponse>('/floor'), enabled: can('floor.read') });
  const tables = floor.data?.tables ?? [];
  const table = tables.find((t) => t.id === tableId);

  const openCheck = useApiMutation({
    idempotent: true,
    silent: true,
    mutationFn: (body: Record<string, unknown>, { idempotencyKey }) => api.post<Check>('/checks', body, { idempotencyKey }),
  });
  const addOrder = useApiMutation({
    idempotent: true,
    silent: true,
    mutationFn: (v: { checkId: string; body: Record<string, unknown> }, { idempotencyKey }) =>
      api.post<Check | Order>(`/checks/${v.checkId}/orders`, v.body, { idempotencyKey }),
    invalidate: [qk.orders(), qk.checks(), qk.floor()],
  });
  const busy = openCheck.isPending || addOrder.isPending;

  const submit = async (force = false) => {
    setError(null);
    if (channel === 'dine_in' && !tableId) return setError('Masa seçin.');
    if (!lines.length) return setError('En az bir ürün ekleyin.');
    if (channel !== 'dine_in' && !name.trim()) return setError('Müşteri adını yazın.');
    if (channel === 'delivery' && !address.trim()) return setError('Teslimat adresini yazın.');
    try {
      const key = `${channel}:${channel === 'dine_in' ? tableId : name.trim()}:${guest?.id ?? ''}`;
      let checkId = channel === 'dine_in' ? table?.check?.id : undefined;
      if (!checkId && opened?.key === key) checkId = opened.id;
      if (!checkId) {
        let guestId = guest?.id;
        if (!guestId && save && channel !== 'dine_in' && phone.trim()) {
          try {
            const created = await api.post<Guest>('/guests', { name: name.trim(), phone: phone.trim() });
            setGuest(created);
            guestId = created.id;
          } catch (err) {
            // Telefon zaten kayıtlıysa sunucu adisyonu o müşteriye bağlar.
            if (!(err instanceof ApiError && err.code === 'GUEST_PHONE_TAKEN')) throw err;
          }
        }
        const check = await openCheck.mutateAsync(channel === 'dine_in'
          ? { channel, tableId, partySize, guestId, force: force || undefined }
          : { channel, partySize: 1, guestId, customerName: name.trim(), customerPhone: phone.trim() || undefined, deliveryAddress: address.trim() || undefined });
        checkId = check.id;
        setOpened({ id: check.id, key });
      }
      await addOrder.mutateAsync({ checkId, body: { items: toItems(lines), note: note.trim() || undefined, isRush: rush } });
      toast.success('Sipariş mutfağa gönderildi.');
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'TABLE_RESERVED_SOON') {
        return setReserved((err.details as { startsAt: string }).startsAt);
      }
      setError(err instanceof Error ? err.message : 'Sipariş gönderilemedi.');
    }
  };

  const channels = (can('floor.read') ? (['dine_in', 'takeaway', 'delivery'] as const) : (['takeaway', 'delivery'] as const))
    .map((c) => ({ value: c, label: CHANNEL_META[c].label }));

  return (
    <Drawer
      wide
      open={open}
      onOpenChange={onOpenChange}
      title="Yeni sipariş"
      footer={
        <>
          <span className="num mr-auto self-center text-2xl font-bold">{formatMoney(cartTotal(lines))}</span>
          <Button variant="primary" loading={busy} onClick={() => void submit()}>Mutfağa gönder</Button>
        </>
      }
    >
      <div className="space-y-4">
        <SegmentedControl className="flex" label="Sipariş tipi" value={channel} onValueChange={(v) => setChannel(v as Channel)}
          options={channels.map((c) => ({ ...c, icon: CHANNEL_META[c.value].icon }))} />
        {can('guests.read') && !(channel === 'dine_in' && table?.check) && (
          <GuestPicker value={guest} onChange={(g) => {
            setGuest(g);
            if (g) { setName(g.name); setPhone(g.phone ?? ''); }
          }} />
        )}
        {channel === 'dine_in' ? (
          floor.data && !tables.length ? (
            <p className="text-muted">
              Henüz masa yok. {can('floor.edit') ? <Link className="font-semibold underline" to="/salon" onClick={() => onOpenChange(false)}>Salondan masa ekleyin.</Link> : 'Yöneticinizden masa eklemesini isteyin.'}
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
              <Field label="Masa" hint={table?.check ? `Açık adisyona (#${table.check.number}) eklenecek.` : undefined}>
                <Select
                  placeholder="Masa seçin"
                  value={tableId}
                  onChange={(e) => setTableId(e.target.value)}
                  options={tables.map((t) => ({ value: t.id, label: `${t.label} · ${floor.data?.sections.find((s) => s.id === t.sectionId)?.name ?? ''}${t.check ? ' · dolu' : ''}` }))}
                />
              </Field>
              {!table?.check && (
                <div className="flex flex-col gap-1">
                  <span className="text-13 font-semibold">Kişi</span>
                  <NumberStepper label="Kişi sayısı" value={partySize} min={1} max={100} onChange={setPartySize} />
                </div>
              )}
            </div>
          )
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Müşteri adı"><Input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} /></Field>
            <Field label="Telefon" optional><Input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={25} /></Field>
            {!guest && canWrite('guests.write') && phone.trim() && (
              <div className="sm:col-span-2"><Switch label="Misafir defterine kaydet" checked={save} onCheckedChange={setSave} /></div>
            )}
            {channel === 'delivery' && (
              <Field label="Teslimat adresi" className="sm:col-span-2"><Input value={address} onChange={(e) => setAddress(e.target.value)} maxLength={200} /></Field>
            )}
          </div>
        )}
        <ProductPicker lines={lines} onChange={setLines} />
        <Field label="Mutfak notu" optional><Textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} /></Field>
        <Switch label="Acil" description="Fiş mutfakta öne çıkar." checked={rush} onCheckedChange={setRush} />
        {error && <p role="alert" className="rounded-control border border-danger px-3 py-2 font-medium text-danger">{error}</p>}
      </div>
      <ConfirmDialog
        open={!!reserved}
        onOpenChange={(o) => !o && setReserved(null)}
        title="Masa rezerve"
        description={reserved ? `Bu masanın saat ${formatTime(reserved)} rezervasyonu var. Yine de oturtulsun mu?` : ''}
        confirmLabel="Yine de oturt"
        onConfirm={() => { setReserved(null); void submit(true); }}
      />
    </Drawer>
  );
}
