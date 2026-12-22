import { CalendarDays, Database, Download, ReceiptText, Users } from 'lucide-react';
import { useState } from 'react';
import { useSession } from '../../app/session';
import { download } from '../../lib/api';
import { useApiMutation } from '../../lib/useApiMutation';
import { Button, Field, Input } from '../../ui';
import { Row, Section } from './Section';

export function DataSettings() {
  const { tenant } = useSession();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const save = useApiMutation({
    mutationFn: (name: 'sales' | 'guests') => download(`/exports/${name}.csv`, `${tenant.slug}-${name}.csv`, { from, to }),
  });
  const button = (name: 'sales' | 'guests', label: string) => (
    <Button aria-label={label} icon={<Download className="size-4" />} loading={save.isPending && save.variables === name} onClick={() => save.mutate(name)}>CSV</Button>
  );
  return (
    <Section id="veri" icon={Database} title="Veri" description="CSV dosyaları Excel ile açılır">
      <div className="divide-y divide-line">
        <Row icon={CalendarDays} label="Tarih aralığı" description="Boş bırakılırsa sunucunun varsayılan aralığı kullanılır">
          <div className="grid grid-cols-2 gap-2 sm:w-[300px]">
            <Field label="Başlangıç" optional><Input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} /></Field>
            <Field label="Bitiş" optional><Input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} /></Field>
          </div>
        </Row>
        <Row icon={ReceiptText} label="Satışları dışa aktar" description="Gün gün ciro ve adisyon">{button('sales', 'Satışlar (CSV)')}</Row>
        <Row icon={Users} label="Misafir listesini dışa aktar" description="Ziyaret, harcama ve alerji bilgisi">{button('guests', 'Misafirler (CSV)')}</Row>
      </div>
    </Section>
  );
}
