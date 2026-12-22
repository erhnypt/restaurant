import type { Guest } from '@sofra/shared';
import { useState, type FormEvent } from 'react';
import { api } from '../../lib/api';
import { errorMessage } from '../../lib/queryClient';
import { qk } from '../../lib/queryKeys';
import { useApiMutation } from '../../lib/useApiMutation';
import { Button, Drawer, Field, FormError, Input, Switch, Textarea } from '../../ui';

const split = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean);

export function GuestForm({ guest, onClose, onSaved }: { guest?: Guest; onClose: () => void; onSaved: (id: string) => void }) {
  const [name, setName] = useState(guest?.name ?? '');
  const [phone, setPhone] = useState(guest?.phone ?? '');
  const [email, setEmail] = useState(guest?.email ?? '');
  const [allergies, setAllergies] = useState(guest?.allergies.join(', ') ?? '');
  const [tags, setTags] = useState(guest?.tags.join(', ') ?? '');
  const [notes, setNotes] = useState(guest?.notes ?? '');
  const [vip, setVip] = useState(guest?.isVip ?? false);
  const [error, setError] = useState<string | null>(null);
  const save = useApiMutation({
    silent: true,
    mutationFn: (body: Record<string, unknown>) => (guest ? api.patch<Guest>(`/guests/${guest.id}`, body) : api.post<Guest>('/guests', body)),
    invalidate: [qk.guests()],
    successMessage: 'Misafir kaydedildi.',
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) return setError('Misafir adını yazın.');
    save.mutate(
      { name: name.trim(), phone: phone.trim() || null, email: email.trim() || null, allergies: split(allergies), tags: split(tags), notes: notes.trim() || null, isVip: vip },
      { onSuccess: (g) => { onClose(); onSaved(g.id); }, onError: (err) => setError(errorMessage(err)) },
    );
  };
  return (
    <Drawer
      open
      onOpenChange={(o) => !o && onClose()}
      title={guest ? 'Misafiri düzenle' : 'Yeni misafir'}
      footer={
        <>
          <Button onClick={onClose}>Vazgeç</Button>
          <Button type="submit" form="guest-form" variant="primary" loading={save.isPending}>Kaydet</Button>
        </>
      }
    >
      <form id="guest-form" noValidate onSubmit={submit} className="space-y-3">
        <FormError>{error}</FormError>
        <Field label="Ad soyad"><Input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} /></Field>
        <Field label="Telefon" optional><Input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={25} /></Field>
        <Field label="E-posta" optional><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={200} /></Field>
        <Field label="Alerjiler" optional hint="Virgülle ayırın. Sağlık bilgisidir; yalnızca misafirin açık rızasıyla kaydedin.">
          <Input value={allergies} onChange={(e) => setAllergies(e.target.value)} />
        </Field>
        <Field label="Etiketler" optional hint="Virgülle ayırın."><Input value={tags} onChange={(e) => setTags(e.target.value)} /></Field>
        <Field label="Not" optional><Textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} /></Field>
        <Switch label="VIP misafir" checked={vip} onCheckedChange={setVip} />
      </form>
    </Drawer>
  );
}
