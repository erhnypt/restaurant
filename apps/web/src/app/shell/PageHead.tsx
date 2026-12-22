import { createContext, useContext, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** Shell'in başlık satırındaki boş yuvalar; sayfalar portal ile doldurur. */
export const PageHeadContext = createContext<{ stats: HTMLElement | null; actions: HTMLElement | null }>({ stats: null, actions: null });

/** h1 yanındaki istatistikler: `<PageStats><HeadStat … /></PageStats>` (en çok 3). */
export function PageStats({ children }: { children: ReactNode }) {
  const { stats } = useContext(PageHeadContext);
  return stats ? createPortal(children, stats) : null;
}

/** Başlık satırının sağ eylem alanı. */
export function PageActions({ children }: { children: ReactNode }) {
  const { actions } = useContext(PageHeadContext);
  return actions ? createPortal(children, actions) : null;
}
