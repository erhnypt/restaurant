import type { Permission, PlanFeature } from '@sofra/shared';
import { Lock, ShieldAlert, Sparkles } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { FEATURE_LABELS } from '../lib/labels';
import { buttonStyles, EmptyState } from '../ui';
import { useSession } from './session';

export function RequirePermission({ permission, children }: { permission: Permission; children: ReactNode }) {
  const { can } = useSession();
  if (can(permission)) return children;
  return <EmptyState icon={ShieldAlert} title="Bu sayfa için yetkiniz yok" description="Erişim gerekiyorsa işletme sahibine başvurun." />;
}

/** Planda olmayan özellik için yükseltme ekranı (P6 sayfaları kullanır). */
export function UpgradeScreen({ feature }: { feature: PlanFeature }) {
  const { can, subscription } = useSession();
  return (
    <EmptyState
      icon={Sparkles}
      title={`${FEATURE_LABELS[feature]} planınızda yok`}
      description={`${subscription.planName} planı bu özelliği içermiyor. ${can('billing.read') ? 'Plan değiştirmek için abonelik sayfasına bakın.' : 'Plan değişikliği için işletme sahibine başvurun.'}`}
      action={can('billing.read') ? <Link to="/ayarlar/abonelik" className={buttonStyles({ variant: 'primary' })}><Lock className="size-4" />Aboneliği görüntüle</Link> : undefined}
    />
  );
}

export function FeatureGate({ feature, children }: { feature: PlanFeature; children: ReactNode }) {
  return useSession().hasFeature(feature) ? children : <UpgradeScreen feature={feature} />;
}
