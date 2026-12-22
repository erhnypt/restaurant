import type { HostInfo } from '../../lib/host';
import { PlanCards } from './Plans';

export function PricingPage({ host }: { host: HostInfo }) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="text-3xl font-bold">Fiyatlar</h1>
      <p className="mt-2 mb-6 max-w-2xl text-base text-muted">
        Aylık abonelik; kurulum ücreti yok.{host.publicSignup && ` ${host.trialDays} günlük deneme için kart istenmez.`} Ödeme şimdilik
        havale/EFT ile alınır.
      </p>
      <PlanCards host={host} />
    </div>
  );
}
