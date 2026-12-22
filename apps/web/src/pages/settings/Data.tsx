import { Download } from 'lucide-react';
import { useState } from 'react';
import { useSession } from '../../app/session';
import { download } from '../../lib/api';
import { useApiMutation } from '../../lib/useApiMutation';
import { Button, Card, CardTitle, Field, Input } from '../../ui';

export function DataSettings() {
  const { tenant } = useSession();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const save = useApiMutation({
    mutationFn: (name: 'sales' | 'guests') => download(`/exports/${name}.csv`, `${tenant.slug}-${name}.csv`, { from, to }),
  });
  return (
    <Card>
      <CardTitle>Verileri dışa aktar</CardTitle>
      <p className="mb-3 text-muted">CSV dosyaları Excel ile açılır. Aralık boş bırakılırsa sunucunun varsayılan aralığı kullanılır.</p>
      <div className="mb-4 grid max-w-md grid-cols-2 gap-3">
        <Field label="Başlangıç" optional><Input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} /></Field>
        <Field label="Bitiş" optional><Input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} /></Field>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button icon={<Download className="size-4" />} loading={save.isPending && save.variables === 'sales'} onClick={() => save.mutate('sales')}>Satışlar (CSV)</Button>
        <Button icon={<Download className="size-4" />} loading={save.isPending && save.variables === 'guests'} onClick={() => save.mutate('guests')}>Misafirler (CSV)</Button>
      </div>
    </Card>
  );
}
