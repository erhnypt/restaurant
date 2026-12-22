import type { searchResponse } from '@sofra/shared';
import { useQuery } from '@tanstack/react-query';
import { Command } from 'cmdk';
import { BookOpen, ContactRound, Receipt, Search, SquareStack } from 'lucide-react';
import { Dialog as RDialog } from 'radix-ui';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import type { z } from 'zod';
import { api } from '../../lib/api';
import { qk } from '../../lib/queryKeys';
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

const itemClass = 'flex min-h-11 cursor-pointer items-center gap-3 rounded-control px-3 data-[selected=true]:bg-surface-2';
const groupClass = '[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-1 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-bold [&_[cmdk-group-heading]]:text-muted';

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
        <RDialog.Overlay className="fixed inset-0 z-40 bg-overlay" />
        <RDialog.Content aria-describedby={undefined} className="fixed top-[12vh] left-1/2 z-50 w-[min(34rem,calc(100vw-1rem))] -translate-x-1/2 overflow-hidden rounded-card border border-line bg-surface shadow-pop">
          <RDialog.Title className="sr-only">Arama ve komutlar</RDialog.Title>
          <Command shouldFilter={false} label="Arama ve komutlar">
            <div className="flex items-center gap-2 border-b border-line px-3">
              <Search aria-hidden className="size-4 text-muted" />
              <Command.Input value={text} onValueChange={setText} placeholder="Sayfa, ürün, misafir, masa veya fiş ara…" className="min-h-12 w-full bg-transparent text-base outline-none placeholder:text-muted" />
            </div>
            <Command.List className="max-h-[50vh] overflow-y-auto p-2">
              <Command.Empty className="px-3 py-6 text-center text-muted">{search.isFetching ? 'Aranıyor…' : 'Sonuç yok.'}</Command.Empty>
              {hits.length > 0 && (
                <Command.Group heading="Sonuçlar" className={groupClass}>
                  {hits.map((h) => {
                    const Icon = RESULT[h.type].icon;
                    return (
                      <Command.Item key={h.type + h.id} value={h.type + h.id} className={itemClass} onSelect={() => run(() => void navigate(RESULT[h.type].to(h.id)))}>
                        <Icon aria-hidden className="size-4 text-muted" />
                        <span className="font-semibold">{h.title}</span>
                        {h.subtitle && <span className="ml-auto text-13 text-muted">{h.subtitle}</span>}
                      </Command.Item>
                    );
                  })}
                </Command.Group>
              )}
              {acts.length > 0 && (
                <Command.Group heading="Eylemler" className={groupClass}>
                  {acts.map((a) => (
                    <Command.Item key={a.id} value={a.id} className={itemClass} onSelect={() => run(a.run)}>
                      <a.icon aria-hidden className="size-4 text-muted" />
                      {a.label}
                    </Command.Item>
                  ))}
                </Command.Group>
              )}
              {pages.length > 0 && (
                <Command.Group heading="Sayfalar" className={groupClass}>
                  {pages.map((n) => (
                    <Command.Item key={n.path} value={n.path} className={itemClass} onSelect={() => run(() => void navigate(n.path))}>
                      <n.icon aria-hidden className="size-4 text-muted" />
                      {n.label}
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
