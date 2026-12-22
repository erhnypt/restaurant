import type { ReactNode } from 'react';
import { Brand } from '../../app/Brand';
import { ThemeButton } from '../../app/ThemeButton';

export function AuthLayout({ title, subtitle, brand, children }: { title: string; subtitle?: ReactNode; brand?: string; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex items-center justify-between gap-3 px-4 py-4 lg:px-6">
        <Brand name={brand} />
        <ThemeButton />
      </header>
      <main className="flex flex-1 items-start justify-center px-4 pt-6 pb-10 sm:items-center sm:pt-0">
        <div className="glass w-full max-w-[440px] rounded-card p-5 sm:p-7">
          <h1 className="text-2xl font-medium tracking-[-0.02em]">{title}</h1>
          {subtitle && <p className="mt-1 text-muted">{subtitle}</p>}
          <div className="mt-5">{children}</div>
        </div>
      </main>
    </div>
  );
}
