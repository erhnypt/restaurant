import { CalendarDays, ChefHat, Clock, Package, ShieldCheck, Smartphone, SquareStack, Users } from 'lucide-react';
import { Link } from 'react-router';
import type { HostInfo } from '../../lib/host';
import { buttonStyles, Chip } from '../../ui';
import { PlanCards } from './Plans';

/** Ürün anlatımı için kodla çizilmiş örnek fiş akışı (gerçek veri değil). */
const DEMO = [
  { table: 'Teras 4', no: 118, tone: 'new', state: 'Yeni', time: '1 dk', items: ['2 × Mercimek çorbası', '1 × Roka salatası'] },
  { table: 'Salon 2', no: 116, tone: 'preparing', state: 'Hazırlanıyor', time: '9 dk', items: ['3 × Izgara köfte', '1 × Fırın sütlaç'] },
  { table: 'Bar 1', no: 115, tone: 'ready', state: 'Hazır', time: '12 dk', items: ['2 × Limonata'] },
] as const;

const FEATURES = [
  { icon: ChefHat, title: 'Mutfak ekranı', text: 'Garson siparişi girer girmez mutfakta görünür. Geciken fiş süresiyle öne çıkar.' },
  { icon: SquareStack, title: 'Salon planı', text: 'Masalarınızı kendi düzeninize göre dizin; boş, dolu, hesap bekleyen masayı bir bakışta görün.' },
  { icon: CalendarDays, title: 'Rezervasyon', text: 'Aynı masaya çakışan kayıt açılamaz. Alerji ve VIP notu servisle birlikte gelir.' },
  { icon: Package, title: 'Stok ve reçete', text: 'Hazırlanan her tabak reçetesine göre stoktan düşer; azalan malzeme uyarır.' },
  { icon: Users, title: 'Ekip ve yetki', text: 'Sahip, müdür, kasiyer, garson, mutfak: herkes yalnızca kendi işini görür.' },
  { icon: ShieldCheck, title: 'Verileriniz ayrı', text: 'Her işletmenin kendi adresi vardır; kayıtlar veritabanı düzeyinde ayrılır.' },
];

export function HomePage({ host }: { host: HostInfo }) {
  return (
    <>
      <section className="mx-auto grid max-w-6xl items-center gap-8 px-4 py-10 lg:grid-cols-2 lg:py-16">
        <div>
          <h1 className="text-3xl font-bold lg:text-[2.75rem] lg:leading-[1.1]">Servisin tamamı tek düzende: sipariş, mutfak, masa, hesap.</h1>
          <p className="mt-4 max-w-xl text-base text-muted">
            Sofra, restoran ve kafeler için aylık abonelikle çalışan yönetim uygulaması. Tarayıcıdan açılır; işletmenize özel
            <span className="font-semibold text-text"> isletmeniz.{host.baseDomain}</span> adresiyle kullanılır.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link to="/kayit" className={buttonStyles({ variant: 'primary', size: 'lg' })}>{host.trialDays} gün ücretsiz dene</Link>
            <Link to="/fiyatlar" className={buttonStyles({ size: 'lg' })}>Fiyatları gör</Link>
          </div>
          <p className="mt-3 flex items-center gap-2 text-13 text-muted"><Smartphone aria-hidden className="size-4" />Telefon ve tablette kurulum gerektirmeden çalışır.</p>
        </div>
        <figure className="rounded-card border border-line bg-surface-2 p-3">
          <ul className="space-y-3">
            {DEMO.map((t) => (
              <li key={t.no} className="rounded-card border border-line bg-surface p-3">
                <div className="flex items-center gap-2">
                  <span className="font-display text-base font-bold">{t.table}</span>
                  <span className="num text-muted">Fiş {t.no}</span>
                  <Chip tone={t.tone} className="ml-auto">{t.state}</Chip>
                </div>
                <div className="mt-2 flex items-end justify-between gap-3">
                  <ul>{t.items.map((i) => <li key={i}>{i}</li>)}</ul>
                  <span className="num inline-flex items-center gap-1 text-13 font-semibold text-muted"><Clock aria-hidden className="size-3.5" />{t.time}</span>
                </div>
              </li>
            ))}
          </ul>
          <figcaption className="px-1 pt-2 text-xs text-muted">Örnek mutfak görünümü</figcaption>
        </figure>
      </section>
      <section aria-labelledby="ozellikler" className="border-y border-line bg-surface">
        <div className="mx-auto max-w-6xl px-4 py-10">
          <h2 id="ozellikler" className="text-2xl font-bold">Günün her saati için</h2>
          <ul className="mt-6 grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <li key={f.title}>
                <f.icon aria-hidden className="size-6 text-primary" />
                <h3 className="mt-2 text-base font-bold">{f.title}</h3>
                <p className="mt-1 text-muted">{f.text}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>
      <section aria-labelledby="planlar" className="mx-auto max-w-6xl px-4 py-10">
        <h2 id="planlar" className="mb-6 text-2xl font-bold">Planlar</h2>
        <PlanCards trialDays={host.trialDays} />
      </section>
    </>
  );
}
