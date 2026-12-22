import { CalendarDays, ChefHat, CircleCheck, CircleDot, Clock, Flame, Package, ShieldCheck, Smartphone, SquareStack, Users } from 'lucide-react';
import { Link } from 'react-router';
import type { HostInfo } from '../../lib/host';
import { buttonStyles, Chip, Tile } from '../../ui';
import { PlanCards } from './Plans';
import { CONTACT_TEXT } from './SignupClosed';

/** Ürün anlatımı için kodla çizilmiş örnek fiş akışı (gerçek veri değil). */
const DEMO = [
  { table: 'Teras 4', no: 118, tile: 'butter', icon: CircleDot, state: 'Yeni', time: '1 dk', items: ['2 × Mercimek çorbası', '1 × Roka salatası'] },
  { table: 'Salon 2', no: 116, tile: 'peach', icon: Flame, state: 'Hazırlanıyor', time: '9 dk', items: ['3 × Izgara köfte', '1 × Fırın sütlaç'] },
  { table: 'Bar 1', no: 115, tile: 'mint', icon: CircleCheck, state: 'Hazır', time: '12 dk', items: ['2 × Limonata'] },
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
          <h1 className="text-[2.125rem] leading-[1.1] font-medium tracking-[-0.02em] lg:text-[3.25rem] lg:leading-[3.375rem]">Servisin tamamı tek düzende: sipariş, mutfak, masa, hesap.</h1>
          <p className="mt-4 max-w-xl text-base text-muted">
            Sofra, restoran ve kafeler için aylık abonelikle çalışan yönetim uygulaması. Tarayıcıdan açılır; işletmenize özel
            <span className="font-semibold text-text"> isletmeniz.{host.baseDomain}</span> adresiyle kullanılır.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            {host.publicSignup && (
              <Link to="/kayit" className={buttonStyles({ variant: 'primary', size: 'lg' })}>{host.trialDays} gün ücretsiz dene</Link>
            )}
            <Link to="/fiyatlar" className={buttonStyles({ size: 'lg' })}>Fiyatları gör</Link>
          </div>
          {!host.publicSignup && <p className="mt-3 font-semibold">{CONTACT_TEXT}</p>}
          <p className="mt-3 flex items-center gap-2 text-13 text-muted"><Smartphone aria-hidden className="size-4" />Telefon ve tablette kurulum gerektirmeden çalışır.</p>
        </div>
        <figure className="glass rounded-card p-3.5">
          <ul className="space-y-3">
            {DEMO.map((t) => (
              <li key={t.no}>
                <Tile tone={t.tile}>
                  <div className="flex items-center gap-2">
                    <span className="text-xl font-semibold">{t.table}</span>
                    <span className="num text-muted">Fiş {t.no}</span>
                    <Chip icon={t.icon} className="ml-auto bg-surface-3 text-text">{t.state}</Chip>
                  </div>
                  <div className="mt-2 flex items-end justify-between gap-3">
                    <ul className="min-w-0 flex-1 rounded-inner bg-surface-2 px-3 py-2">{t.items.map((i) => <li key={i}>{i}</li>)}</ul>
                    <span className="num inline-flex items-center gap-1 text-13 font-semibold"><Clock aria-hidden className="size-3.5" />{t.time}</span>
                  </div>
                </Tile>
              </li>
            ))}
          </ul>
          <figcaption className="px-1 pt-2 text-xs text-muted">Örnek mutfak görünümü</figcaption>
        </figure>
      </section>
      <section aria-labelledby="ozellikler" className="mx-auto max-w-6xl px-4 py-10">
        <h2 id="ozellikler" className="text-2xl font-semibold">Günün her saati için</h2>
        <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <li key={f.title} className="glass rounded-card p-5">
              <span className="grid size-[42px] place-items-center rounded-[12px] bg-primary bg-linear-to-br from-peach to-peach-strong text-on-primary">
                <f.icon aria-hidden className="size-5" />
              </span>
              <h3 className="mt-3 text-base font-semibold">{f.title}</h3>
              <p className="mt-1 text-muted">{f.text}</p>
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="planlar" className="mx-auto max-w-6xl px-4 py-10">
        <h2 id="planlar" className="mb-6 text-2xl font-semibold">Planlar</h2>
        <PlanCards host={host} />
      </section>
    </>
  );
}
