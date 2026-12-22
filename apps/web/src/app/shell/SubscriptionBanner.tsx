import { Info, TriangleAlert } from 'lucide-react';
import { Link } from 'react-router';
import { cn } from '../../lib/cn';
import { formatDate } from '../../lib/format';
import { useSession } from '../session';

export function SubscriptionBanner() {
  const { subscription: s, can } = useSession();
  let text: string | null = null;
  let urgent = true;
  if (s.status === 'past_due') text = `Ödeme gecikti. ${s.daysLeft} gün içinde ödenmezse hesap salt okunur olur.`;
  else if (s.status === 'read_only') {
    text = `Hesap salt okunur: yeni kayıt ve değişiklik yapılamaz. ${s.daysLeft} gün sonra erişim kapanır.`;
  } else if (s.status === 'cancelled') text = `Abonelik iptal edildi. Veriler ${s.daysLeft} gün daha salt okunur açık.`;
  else if (s.status === 'trialing') {
    urgent = s.daysLeft <= 3;
    text = `Deneme süreniz ${s.daysLeft} gün sonra (${formatDate(s.paidThrough)}) bitiyor.`;
  }
  if (!text) return null;
  const Icon = urgent ? TriangleAlert : Info;
  return (
    <div
      role="status"
      data-testid="subscription-banner"
      data-status={s.status}
      className={cn('flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line px-4 py-2 font-medium', urgent ? 'bg-surface-2' : 'bg-primary-soft')}
    >
      <Icon aria-hidden className={cn('size-4 shrink-0', urgent ? 'text-status-late' : 'text-primary')} />
      <span className="min-w-0 flex-1">{text}</span>
      {can('billing.read') && (
        <Link to="/ayarlar/abonelik" className="inline-flex min-h-11 items-center font-bold underline underline-offset-4">
          Ödeme bilgileri
        </Link>
      )}
    </div>
  );
}
