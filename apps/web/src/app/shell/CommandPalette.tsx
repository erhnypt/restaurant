import type { searchResponse } from '@sofra/shared';
import { useQuery } from '@tanstack/react-query';
import { Command } from 'cmdk';
import { ArrowUpRight, BookOpen, ChevronRight, ContactRound, Receipt, Search, SquareStack, type LucideIcon } from 'lucide-react';
import { Dialog as RDialog } from 'radix-ui';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import type { z } from 'zod';
import { api } from '../../lib/api';
import { qk } from '../../lib/queryKeys';
import { overlayStyles } from '../../ui/overlays';
import { NAV } from '../nav';
import { useSession } from '../session';
import type { QuickAction } from './useActions';

type Results = z.infer<typeof searchResponse>;
const RESULT = {
  product: { icon: BookOpen, to: (id: string) => `/menu?urun=${id}`, permission: 'menu.read' },
  guest: { icon: ContactRound, to: (id: string) => `/misafirler?misafir=${id}`, permission: 'guests.read' },
  table: { icon: SquareStack, to: (id: string) => `/salon?masa=${id}`, permission: 'floor.read' },
  check: { icon: Receipt, to: (id: string) => `/salon?adisyon=${id}`, permission: 'floor.read' },
} as const;

const itemClass = 'flex min-h-[60px] cursor-pointer items-center gap-3 rounded-inner px-2.5 data-[selected=true]:bg-surface-2';
const groupClass = '[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:pt-3 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-bold [&_[cmdk-group-heading]]:text-muted';

function Row({ icon: Icon, title, sub }: { icon: LucideIcon; title: string; sub?: string | null }) {
  return (
    <>
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-surface-2">
        <Icon aria-hidden className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-bold">{title}</span>
        {sub && <span className="block truncate text-13 text-muted">{sub}</span>}
      </span>
      <ChevronRight aria-hidden className="size-4 shrink-0 text-muted" />
    </>
  );
}

export function CommandPalette({ open, onOpenChange, actions }: { open: boolean; onOpenChange: (v: boolean) => void; actions: QuickAction[] }) {
  const { can } = useSession();
  const navigate = useNavigate();
  const [text, setText] = useState('');
  const [term, setTerm] = useState('');

  useEffect(() => {
    const id = setTimeout(() => setTerm(text.trim()), 200);
    return () => clearTimeout(id);
  }, [text]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onOpenChange]);

  const search = useQuery({
    queryKey: qk.search(term),
    queryFn: ({ signal }) => api.get<Results>('/search', { q: term }, signal),
    enabled: open && term.length >= 2,
  });
  const run = (fn: () => void) => {
    onOpenChange(false);
    setText('');
    setTerm('');
    fn();
  };
  const match = (label: string) => label.toLocaleLowerCase('tr-TR').includes(text.trim().toLocaleLowerCase('tr-TR'));
  const pages = NAV.filter((n) => (!n.permission || can(n.permission)) && match(n.label));
  const acts = actions.filter((a) => match(a.label));
  const hits = (term.length >= 2 ? (search.data?.data ?? []) : []).filter((h) => can(RESULT[h.type].permission));

  return (
    <RDialog.Root open={open} onOpenChange={onOpenChange}>
      <RDialog.Portal>
        <RDialog.Overlay className={overlayStyles} />
        <RDialog.Content aria-describedby={undefined} className="fixed top-[min(108px,8dvh)] left-1/2 z-50 w-[min(38.75rem,calc(100vw-1rem))] -translate-x-1/2 overflow-hidden rounded-dialog border border-line bg-surface shadow-pop">
          <RDialog.Title className="sr-only">Arama ve komutlar</RDialog.Title>
          <Command shouldFilter={false} label="Arama ve komutlar">
            <div className="flex h-[60px] items-center gap-3 border-b border-line px-4.5">
              <Search aria-hidden className="size-4.5 text-muted" />
              <Command.Input value={text} onValueChange={setText} placeholder="Sayfa, ürün, misafir, masa veya fiş ara…" className="h-full min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted" />
              <RDialog.Close className="hit h-7 rounded-[8px] border border-line bg-surface-2 px-2 text-13 font-semibold text-muted">esc</RDialog.Close>
            </div>
            <Command.List className="max-h-[min(28rem,60dvh)] overflow-y-auto px-2 pb-2">
              <Command.Empty className="px-3 py-6 text-center text-muted">{search.isFetching ? 'Aranıyor…' : 'Sonuç yok.'}</Command.Empty>
              {hits.length > 0 && (
                <Command.Group heading="Sonuçlar" className={groupClass}>
                  {hits.map((h) => (
                    <Command.Item key={h.type + h.id} value={h.type + h.id} className={itemClass} onSelect={() => run(() => void navigate(RESULT[h.type].to(h.id)))}>
                      <Row icon={RESULT[h.type].icon} title={h.title} sub={h.subtitle} />
                    </Command.Item>
                  ))}
                </Command.Group>
              )}
              {acts.length > 0 && (
                <Command.Group heading="Eylemler" className={groupClass}>
                  {acts.map((a) => (
                    <Command.Item key={a.id} value={a.id} className={itemClass} onSelect={() => run(a.run)}>
                      <Row icon={a.icon} title={a.label} />
                    </Command.Item>
                  ))}
                </Command.Group>
              )}
              {pages.length > 0 && (
                <Command.Group heading="Sayfalar" className={groupClass}>
                  {pages.map((n) => (
                    <Command.Item key={n.path} value={n.path} className={itemClass} onSelect={() => run(() => void navigate(n.path))}>
                      <Row icon={ArrowUpRight} title={n.label} sub="Sayfaya git" />
                    </Command.Item>
                  ))}
                </Command.Group>
              )}
            </Command.List>
          </Command>
        </RDialog.Content>
      </RDialog.Portal>
    </RDialog.Root>
  );
}
