import { Drawer, EmptyState } from '../../ui';

export interface NewOrderDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Yer tutucu (P5): üst çubuk "Yeni → Sipariş" ve ⌘K bunu açar. Adlı export ve props korunmalı. */
export function NewOrderDrawer({ open, onOpenChange }: NewOrderDrawerProps) {
  return (
    <Drawer wide open={open} onOpenChange={onOpenChange} title="Yeni sipariş">
      <EmptyState title="Sipariş formu hazırlanıyor" />
    </Drawer>
  );
}
