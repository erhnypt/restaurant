import { Link, NavLink, Outlet, ScrollRestoration } from 'react-router';
import { Brand } from '../../app/Brand';
import { ThemeButton } from '../../app/ThemeButton';
import { cn } from '../../lib/cn';
import { buttonStyles } from '../../ui';

const navClass = ({ isActive }: { isActive: boolean }) =>
  cn('inline-flex min-h-11 items-center rounded-control px-2 font-semibold sm:px-3', isActive ? 'text-primary' : 'text-muted hover:text-text');

export function MarketingLayout() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-1 gap-y-1 px-4 py-2">
          <Link to="/" className="mr-auto inline-flex min-h-11 items-center" aria-label="Sofra ana sayfa">
            <Brand />
          </Link>
          <nav aria-label="Ana menü" className="order-last flex w-full items-center sm:order-none sm:w-auto">
            <NavLink to="/fiyatlar" className={navClass}>Fiyatlar</NavLink>
            <NavLink to="/giris" className={navClass}>Giriş</NavLink>
          </nav>
          <ThemeButton />
          <Link to="/kayit" className={buttonStyles({ variant: 'primary' })}>Ücretsiz dene</Link>
        </div>
      </header>
      <main className="flex-1">
        <Outlet />
      </main>
      <footer className="border-t border-line bg-surface">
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
