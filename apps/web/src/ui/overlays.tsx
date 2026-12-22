import { X } from 'lucide-react';
import { Dialog as RDialog, DropdownMenu, Popover as RPopover, Tooltip as RTooltip } from 'radix-ui';
import { useState, type ReactElement, type ReactNode } from 'react';
import { cn } from '../lib/cn';
import { Button, IconButton } from './Button';

interface PanelProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  /** Altta sabit eylem satırı. */
  footer?: ReactNode;
}

function Panel({ open, onOpenChange, title, description, children, footer, className }: PanelProps & { className: string }) {
  return (
    <RDialog.Root open={open} onOpenChange={onOpenChange}>
      <RDialog.Portal>
        <RDialog.Overlay className="fixed inset-0 z-40 bg-overlay [animation:fade-in_150ms_ease-out]" />
        <RDialog.Content
          {...(description ? {} : { 'aria-describedby': undefined })}
          className={cn('fixed z-50 flex flex-col border border-line bg-surface shadow-pop', className)}
        >
          <header className="flex items-start justify-between gap-3 border-b border-line py-3 pr-3 pl-4">
            <div className="min-w-0 self-center">
              <RDialog.Title className="font-display text-xl font-bold">{title}</RDialog.Title>
              {description && <RDialog.Description className="text-13 text-muted">{description}</RDialog.Description>}
            </div>
            <RDialog.Close asChild>
              <IconButton label="Kapat">
                <X className="size-5" />
              </IconButton>
            </RDialog.Close>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto p-4">{children}</div>
          {footer && <footer className="flex flex-wrap justify-end gap-2 border-t border-line p-3">{footer}</footer>}
        </RDialog.Content>
      </RDialog.Portal>
    </RDialog.Root>
  );
}

export const Dialog = (p: PanelProps) => (
  <Panel
    {...p}
    className="inset-x-0 bottom-0 max-h-[92dvh] rounded-t-card [animation:rise-in_160ms_ease-out] sm:inset-auto sm:top-1/2 sm:left-1/2 sm:w-[min(32rem,calc(100vw-2rem))] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-card"
  />
);

/** Sağdan açılan çekmece (mobilde tam ekran). `wide` adisyon/sipariş gibi yoğun içerik için. */
export const Drawer = ({ wide, ...p }: PanelProps & { wide?: boolean }) => (
  <Panel {...p} className={cn('inset-y-0 right-0 w-full border-y-0 border-r-0 [animation:slide-in_180ms_ease-out]', wide ? 'sm:w-[40rem]' : 'sm:w-[28rem]')} />
);

export function ConfirmDialog({ open, onOpenChange, title, description, confirmLabel, danger, loading, onConfirm, children }: {
  open: boolean; onOpenChange: (v: boolean) => void; title: string; description?: ReactNode;
  confirmLabel: string; danger?: boolean; loading?: boolean; onConfirm: () => void; children?: ReactNode;
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      footer={
        <>
          <Button onClick={() => onOpenChange(false)}>Vazgeç</Button>
          <Button variant={danger ? 'danger' : 'primary'} loading={loading} onClick={onConfirm}>{confirmLabel}</Button>
        </>
      }
    >
      {description && <p>{description}</p>}
      {children}
    </Dialog>
  );
}

export type MenuItem =
  | { label: ReactNode; icon?: ReactNode; onSelect: () => void; danger?: boolean; disabled?: boolean }
  | 'separator';

export function Menu({ trigger, items, header, align = 'end' }: { trigger: ReactElement; items: MenuItem[]; header?: ReactNode; align?: 'start' | 'end' }) {
  const [open, setOpen] = useState(false);
  return (
    <DropdownMenu.Root open={open} onOpenChange={setOpen}>
      <DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align={align} sideOffset={6} className="z-50 min-w-52 rounded-card border border-line bg-surface p-1 shadow-pop">
          {header && <DropdownMenu.Label className="border-b border-line px-3 py-2">{header}</DropdownMenu.Label>}
          {items.map((item, i) =>
            item === 'separator' ? (
              <DropdownMenu.Separator key={i} className="my-1 h-px bg-line" />
            ) : (
              <DropdownMenu.Item
                key={i}
                disabled={item.disabled}
                onSelect={item.onSelect}
                className={cn('flex min-h-11 cursor-pointer items-center gap-2 rounded-control px-3 outline-none data-[disabled]:opacity-50 data-[highlighted]:bg-surface-2', item.danger && 'text-danger')}
              >
                {item.icon}
                {item.label}
              </DropdownMenu.Item>
            ),
          )}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

export function Popover({ trigger, children, label }: { trigger: ReactElement; children: ReactNode; label: string }) {
  return (
    <RPopover.Root>
      <RPopover.Trigger asChild>{trigger}</RPopover.Trigger>
      <RPopover.Portal>
        <RPopover.Content aria-label={label} align="end" sideOffset={6} collisionPadding={8} className="z-50 max-h-[70dvh] w-[min(22rem,calc(100vw-1rem))] overflow-y-auto rounded-card border border-line bg-surface shadow-pop">
          {children}
        </RPopover.Content>
      </RPopover.Portal>
    </RPopover.Root>
  );
}

export function Tooltip({ content, children, side = 'top' }: { content: ReactNode; children: ReactElement; side?: 'top' | 'right' | 'bottom' | 'left' }) {
  return (
    <RTooltip.Provider delayDuration={250}>
      <RTooltip.Root>
        <RTooltip.Trigger asChild>{children}</RTooltip.Trigger>
        <RTooltip.Portal>
          <RTooltip.Content side={side} sideOffset={6} className="z-50 rounded-control bg-text px-2 py-1 text-xs font-semibold text-bg shadow-pop">
            {content}
          </RTooltip.Content>
        </RTooltip.Portal>
      </RTooltip.Root>
    </RTooltip.Provider>
  );
}
