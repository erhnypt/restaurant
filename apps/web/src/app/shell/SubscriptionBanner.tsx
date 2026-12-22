import { Info, TriangleAlert } from 'lucide-react';
import { Link } from 'react-router';
import { cn } from '../../lib/cn';
import { formatDate } from '../../lib/format';
import { useSession } from '../session';

export function SubscriptionBanner({ className }: { className?: string }) {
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
      className={cn('flex min-h-11 flex-wrap items-center gap-x-3 rounded-[22px] px-4 font-semibold', urgent ? 'tile-peach' : 'glass', className)}
    >
      <Icon aria-hidden className={cn('size-4 shrink-0', !urgent && 'text-accent-text')} />
      <span className="min-w-0 flex-1 py-2">{text}</span>
      {can('billing.read') && (
        <Link to="/ayarlar/abonelik" className="inline-flex min-h-11 items-center font-bold underline underline-offset-4">
          Ödeme bilgileri
        </Link>
      )}
    </div>
  );
}
