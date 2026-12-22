import { PauseCircle } from 'lucide-react';
import { download } from '../../lib/api';
import { errorMessage } from '../../lib/queryClient';
import { BillingPanel } from '../../pages/settings/BillingPanel';
import { toast } from 'sonner';
import { Button } from '../../ui';
import { Brand } from '../Brand';
import { useSession } from '../session';
import { useLogout } from '../useLogout';

/** Askıda her şey 402 döner; /me yoklanır, ödeme işlenince ekran kendiliğinden kalkar. */
export function SuspendedScreen() {
  const { can, tenant, subscription } = useSession();
  const logout = useLogout();
  const save = (name: 'sales' | 'guests') =>
    download(`/exports/${name}.csv`, `${tenant.slug}-${name}.csv`).catch((e) => toast.error(errorMessage(e)));
  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col justify-center gap-4 px-4 py-8">
      <Brand name={tenant.name} />
      <div className="glass rounded-card p-6 text-center">
        <PauseCircle aria-hidden className="mx-auto size-10 text-status-late" />
        <h1 className="mt-3 text-2xl font-semibold">{subscription.status === 'cancelled' ? 'Abonelik sona erdi' : 'Abonelik askıda'}</h1>
        <p className="mt-1 text-muted">
          {can('billing.read')
            ? 'Verileriniz duruyor. Ödeme işlendiğinde erişim kendiliğinden açılır; sayfayı yenilemeniz gerekmez.'
            : 'İşletmenin Sofra erişimi şu anda kapalı. İşletme sahibine başvurun.'}
        </p>
      </div>
      {can('billing.read') && <BillingPanel />}
      <div className="flex flex-wrap gap-2">
        {can('exports.read') && (
          <>
            <Button onClick={() => void save('sales')}>Satışları indir (CSV)</Button>
            <Button onClick={() => void save('guests')}>Misafirleri indir (CSV)</Button>
          </>
        )}
        <Button variant="ghost" onClick={() => logout.mutate()} loading={logout.isPending}>Çıkış yap</Button>
      </div>
    </main>
  );
}
