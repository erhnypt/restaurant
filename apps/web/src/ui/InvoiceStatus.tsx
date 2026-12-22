import type { Invoice } from '@sofra/shared';
import { Ban, CircleCheck, Clock } from 'lucide-react';
import { Chip } from './display';

export function InvoiceStatus({ status }: { status: Invoice['status'] }) {
  if (status === 'paid') return <Chip tone="ready" icon={CircleCheck}>Ödendi</Chip>;
  if (status === 'void') return <Chip icon={Ban}>İptal</Chip>;
  return <Chip tone="preparing" icon={Clock}>Açık</Chip>;
}
