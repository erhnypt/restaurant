import { Link, NavLink, Outlet, ScrollRestoration } from 'react-router';
import { Brand } from '../../app/Brand';
import { ThemeButton } from '../../app/ThemeButton';
import { cn } from '../../lib/cn';
import type { HostInfo } from '../../lib/host';
import { buttonStyles } from '../../ui';

const navClass = ({ isActive }: { isActive: boolean }) =>
  cn('hit inline-flex h-[42px] items-center rounded-full px-5 font-semibold after:!inset-x-0', isActive ? 'bg-primary text-on-primary' : 'hover:bg-surface-2');

export function MarketingLayout({ host }: { host: HostInfo }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header>
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-2 gap-y-2 px-4 pt-4 lg:pt-[22px]">
          <Link to="/" className="mr-auto inline-flex min-h-11 items-center" aria-label="Sofra ana sayfa">
            <Brand />
          </Link>
          <nav aria-label="Ana menü" className="tabs-surface order-last mx-auto flex h-[50px] items-center gap-0.5 rounded-full p-[3px] sm:order-none">
            <NavLink to="/fiyatlar" className={navClass}>Fiyatlar</NavLink>
            <NavLink to="/giris" className={navClass}>Giriş</NavLink>
          </nav>
          <div className="flex items-center gap-2 sm:ml-auto">
            <ThemeButton />
            {host.publicSignup && <Link to="/kayit" className={buttonStyles({ variant: 'primary' })}>Ücretsiz dene</Link>}
          </div>
        </div>
      </header>
      <main className="flex-1">
        <Outlet />
      </main>
      <footer className="border-t border-line">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-6 gap-y-1 px-4 py-4 text-13 text-muted">
          <span>Sofra · restoran yönetimi</span>
          <span>Sofra yazarkasa/ÖKC değildir; çıktılarının mali değeri yoktur.</span>
          <span className="flex gap-4 sm:ml-auto">
            <Link to="/kvkk" className="inline-flex min-h-11 items-center underline">KVKK</Link>
            <Link to="/kosullar" className="inline-flex min-h-11 items-center underline">Kullanım koşulları</Link>
          </span>
        </div>
      </footer>
      <ScrollRestoration />
    </div>
  );
}
