import { Hammer } from 'lucide-react';
import { EmptyState } from '../ui';

export function PlaceholderPage({ title }: { title: string }) {
  return (
    <div className="rounded-card border border-dashed border-line-strong">
      <EmptyState icon={Hammer} title={`${title} hazırlanıyor`} description="Bu ekran sonraki iş paketinde eklenecek." />
    </div>
  );
}
