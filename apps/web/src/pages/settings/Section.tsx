import type { LucideIcon } from 'lucide-react';
import { cloneElement, useId, type ReactElement, type ReactNode } from 'react';
import { Card } from '../../ui';

/** Ayar kartı: şeftali ikon karosu + ad + açıklama. `id` sekmeden kaydırma hedefidir. */
export function Section({ id, icon: Icon, title, description, action, children }: {
  id: string; icon: LucideIcon; title: string; description: string; action?: ReactNode; children: ReactNode;
}) {
  return (
    <Card id={`ayar-${id}`} className="scroll-mt-16">
      <header className="mb-2 flex flex-wrap items-center gap-3">
        <span aria-hidden className="tile-peach grid size-[42px] shrink-0 place-items-center rounded-[12px] shadow-accent">
          <Icon className="size-4.5" />
        </span>
        <div className="min-w-0 flex-1 basis-40">
          <h2 className="text-base font-semibold">{title}</h2>
          <p className="text-13 text-muted">{description}</p>
        </div>
        {action}
      </header>
      {children}
    </Card>
  );
}

const Tile = ({ icon: Icon }: { icon: LucideIcon }) => (
  <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-surface-2 text-muted">
    <Icon className="size-4" />
  </span>
);

/** İkon karosu, etiket + açıklama, sağda kontrol. */
export function Row({ icon, label, description, children }: { icon: LucideIcon; label: ReactNode; description?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5">
      <Tile icon={icon} />
      <div className="min-w-0 flex-1 basis-40">
        <div className="font-semibold">{label}</div>
        {description && <div className="text-13 text-muted">{description}</div>}
      </div>
      <div className="ml-auto max-w-full">{children}</div>
    </div>
  );
}

/** Etiketi kontrole bağlı satır (`Field`in yatay hâli). */
export function FieldRow({ icon, label, description, children }: {
  icon: LucideIcon; label: string; description?: ReactNode; children: ReactElement<Record<string, unknown>>;
}) {
  const id = useId();
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5">
      <Tile icon={icon} />
      <div className="min-w-0 flex-1 basis-40">
        <label htmlFor={id} className="block font-semibold">{label}</label>
        {description && <p id={`${id}-note`} className="text-13 text-muted">{description}</p>}
      </div>
      <div className="w-full sm:w-[300px]">
        {cloneElement(children, { id, 'aria-describedby': description ? `${id}-note` : undefined })}
      </div>
    </div>
  );
}
