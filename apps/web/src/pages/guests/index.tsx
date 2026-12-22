import type { Guest } from '@sofra/shared';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { useSession } from '../../app/session';
import { Card } from '../../ui';
import { GuestDrawer } from './GuestDrawer';
import { GuestForm } from './GuestForm';
import { GuestList } from './GuestList';

export default function GuestsPage() {
  const { canWrite } = useSession();
  const write = canWrite('guests.write');
  const [params, setParams] = useSearchParams();
  const [editing, setEditing] = useState<Guest | null>(null);
  const selected = params.get('misafir');
  const creating = params.get('yeni') === '1' && write;
  const open = (id: string | null) => setParams(id ? { misafir: id } : {}, { replace: true });

  return (
    <>
      <Card>
        <GuestList onOpen={open} onAdd={write ? () => setParams({ yeni: '1' }) : undefined} />
      </Card>
      {selected && !editing && <GuestDrawer id={selected} onClose={() => open(null)} onEdit={setEditing} />}
      {(creating || editing) && (
        <GuestForm guest={editing ?? undefined} onClose={() => { setEditing(null); if (creating) open(null); }} onSaved={open} />
      )}
    </>
  );
}
