import type { MenuCategory } from '@sofra/shared';
import { Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { api } from '../../lib/api';
import { errorMessage } from '../../lib/queryClient';
import { qk } from '../../lib/queryKeys';
import { useApiMutation } from '../../lib/useApiMutation';
import { Button, ConfirmDialog, Drawer, Field, FormError, IconButton, Input } from '../../ui';

function Row({ category, onDelete }: { category: MenuCategory; onDelete: () => void }) {
  const [name, setName] = useState(category.name);
  const save = useApiMutation({
    mutationFn: (value: string) => api.patch(`/menu/categories/${category.id}`, { name: value }),
    invalidate: [qk.menu()],
    successMessage: 'Kategori güncellendi.',
  });
  const changed = name.trim() !== '' && name.trim() !== category.name;
  return (
    <li className="flex items-center gap-2 py-2">
      <Input aria-label={`${category.name} kategorisinin adı`} value={name} onChange={(e) => setName(e.target.value)} />
      {changed ? (
        <Button loading={save.isPending} onClick={() => save.mutate(name.trim())}>Kaydet</Button>
      ) : (
        <span className="num w-20 shrink-0 text-right text-13 text-muted">{category.productCount} ürün</span>
      )}
      <IconButton label={`${category.name} kategorisini sil`} disabled={category.productCount > 0} onClick={onDelete}>
        <Trash2 className="size-4" />
      </IconButton>
    </li>
  );
}

export function CategoryDrawer({ open, onOpenChange, categories }: { open: boolean; onOpenChange: (v: boolean) => void; categories: MenuCategory[] }) {
  const [name, setName] = useState('');
  const [deleting, setDeleting] = useState<MenuCategory | null>(null);
  const create = useApiMutation({
    silent: true,
    mutationFn: (value: string) => api.post('/menu/categories', { name: value, sort: Math.min(1000, categories.length) }),
    invalidate: [qk.menu()],
    successMessage: 'Kategori eklendi.',
    onSuccess: () => setName(''),
  });
  const remove = useApiMutation({
    mutationFn: (id: string) => api.delete(`/menu/categories/${id}`),
    invalidate: [qk.menu()],
    onSuccess: () => setDeleting(null),
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (name.trim()) create.mutate(name.trim());
  };
  return (
    <Drawer open={open} onOpenChange={onOpenChange} title="Kategoriler">
      <form onSubmit={submit} className="space-y-2">
        <div className="flex items-end gap-2">
          <Field label="Yeni kategori" className="flex-1"><Input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} /></Field>
          <Button type="submit" variant="primary" loading={create.isPending} disabled={!name.trim()}>Ekle</Button>
        </div>
        <FormError>{create.error ? errorMessage(create.error) : null}</FormError>
      </form>
      <ul className="mt-4 divide-y divide-line">
        {categories.map((c) => <Row key={c.id} category={c} onDelete={() => setDeleting(c)} />)}
      </ul>
      {categories.some((c) => c.productCount > 0) && <p className="mt-2 text-13 text-muted">Ürünü olan kategori silinemez.</p>}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(v) => !v && setDeleting(null)}
        title="Kategori silinsin mi?"
        description={deleting ? `"${deleting.name}" kategorisi silinecek.` : undefined}
        confirmLabel="Sil"
        danger
        loading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting.id)}
      />
    </Drawer>
  );
}
