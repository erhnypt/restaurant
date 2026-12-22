import type { ReactNode } from 'react';
import { Brand } from '../../app/Brand';
import { ThemeButton } from '../../app/ThemeButton';

export function AuthLayout({ title, subtitle, brand, children }: { title: string; subtitle?: ReactNode; brand?: string; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex items-center justify-between gap-3 px-4 py-3">
        <Brand name={brand} />
        <ThemeButton />
      </header>
      <main className="flex flex-1 items-start justify-center px-4 pt-6 pb-10 sm:items-center sm:pt-0">
        <div className="w-full max-w-sm rounded-card border border-line bg-surface p-5 sm:p-6">
          <h1 className="text-2xl font-bold">{title}</h1>
          {subtitle && <p className="mt-1 text-muted">{subtitle}</p>}
          <div className="mt-5">{children}</div>
        </div>
      </main>
    </div>
  );
}
