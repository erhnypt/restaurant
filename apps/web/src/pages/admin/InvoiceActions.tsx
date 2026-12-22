import type { BillingMethod, Invoice } from '@sofra/shared';
import { useState, type FormEvent } from 'react';
import { api } from '../../lib/api';
import { formatMoney } from '../../lib/format';
import { METHOD_LABELS } from '../../lib/labels';
import { qk } from '../../lib/queryKeys';
import { errorMessage } from '../../lib/queryClient';
import { useApiMutation } from '../../lib/useApiMutation';
import { Button, Dialog, Field, FormError, Input, MoneyInput, Select, Textarea } from '../../ui';

/** datetime-local için yerel "şimdi". */
const localNow = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

function PayForm({ invoice, onDone }: { invoice: Invoice; onDone: () => void }) {
  const [amount, setAmount] = useState<number | null>(invoice.total);
  const [method, setMethod] = useState<BillingMethod>('bank_transfer');
  const [paidAt, setPaidAt] = useState(localNow);
  const [reference, setReference] = useState('');
  const [externalInvoiceNo, setExternal] = useState('');
  const [note, setNote] = useState('');
  const pay = useApiMutation({
    silent: true,
    successMessage: 'Ödeme işlendi.',
    invalidate: [qk.platform()],
    mutationFn: () =>
      api.post(`/platform/invoices/${invoice.id}/pay`, {
        amount,
        method,
        paidAt: new Date(paidAt).toISOString(),
        reference: reference || undefined,
        note: note || undefined,
        externalInvoiceNo: externalInvoiceNo || undefined,
      }),
    onSuccess: onDone,
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    pay.mutate();
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Tutar" hint={`Fatura toplamı ${formatMoney(invoice.total)}; tam eşleşmeli.`} error={amount !== invoice.total ? 'Tutar fatura toplamından farklı.' : undefined}>
        <MoneyInput value={amount} onChange={setAmount} />
      </Field>
      <Field label="Yöntem">
        <Select value={method} onChange={(e) => setMethod(e.target.value as BillingMethod)} options={Object.entries(METHOD_LABELS).map(([value, label]) => ({ value, label }))} />
      </Field>
      <Field label="Ödeme zamanı">
        <Input type="datetime-local" required value={paidAt} onChange={(e) => setPaidAt(e.target.value)} />
      </Field>
      <Field label="Dekont / referans" optional>
        <Input value={reference} onChange={(e) => setReference(e.target.value)} />
      </Field>
      <Field label="e-Arşiv fatura no" optional>
        <Input value={externalInvoiceNo} onChange={(e) => setExternal(e.target.value)} />
      </Field>
      <Field label="Not" optional>
        <Textarea value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <FormError>{pay.error ? errorMessage(pay.error) : null}</FormError>
      <Button type="submit" variant="primary" className="w-full" loading={pay.isPending} disabled={amount !== invoice.total || !paidAt}>Ödemeyi kaydet</Button>
    </form>
  );
}

export function InvoiceActions({ invoice }: { invoice: Invoice }) {
  const [open, setOpen] = useState<'pay' | 'void' | null>(null);
  const [reason, setReason] = useState('');
  const voided = useApiMutation({
    successMessage: 'Fatura iptal edildi.',
    invalidate: [qk.platform()],
    mutationFn: () => api.post(`/platform/invoices/${invoice.id}/void`, { reason }),
    onSuccess: () => setOpen(null),
  });
  if (invoice.status !== 'open') return null;
  return (
    <span className="inline-flex flex-wrap justify-end gap-2">
      <Button variant="primary" onClick={() => setOpen('pay')}>Ödendi işaretle</Button>
      <Button variant="dangerOutline" onClick={() => setOpen('void')}>İptal et</Button>
      <Dialog open={open === 'pay'} onOpenChange={(v) => !v && setOpen(null)} title="Ödeme işaretle" description={invoice.number}>
        <PayForm invoice={invoice} onDone={() => setOpen(null)} />
      </Dialog>
      <Dialog
        open={open === 'void'}
        onOpenChange={(v) => !v && setOpen(null)}
        title="Faturayı iptal et"
        description={invoice.number}
        footer={<Button variant="danger" loading={voided.isPending} disabled={!reason.trim()} onClick={() => voided.mutate()}>Faturayı iptal et</Button>}
      >
        <Field label="Gerekçe">
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
      </Dialog>
    </span>
  );
}
