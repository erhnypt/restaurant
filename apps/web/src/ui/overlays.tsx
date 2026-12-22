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

export const overlayStyles = 'fixed inset-0 z-40 bg-overlay backdrop-blur-[10px] [animation:fade-in_180ms_var(--ease-ui)]';

function Panel({ open, onOpenChange, title, description, children, footer, className }: PanelProps & { className: string }) {
  return (
    <RDialog.Root open={open} onOpenChange={onOpenChange}>
      <RDialog.Portal>
        <RDialog.Overlay className={overlayStyles} />
        <RDialog.Content
          {...(description ? {} : { 'aria-describedby': undefined })}
          className={cn('fixed z-50 flex flex-col border border-line bg-surface shadow-pop', className)}
        >
          <header className="flex items-start justify-between gap-3 px-5.5 pt-4.5 pb-2">
            <div className="min-w-0 self-center">
              <RDialog.Title className="text-[1.25rem] leading-7 font-bold">{title}</RDialog.Title>
              {description && <RDialog.Description className="mt-0.5 text-sm text-muted">{description}</RDialog.Description>}
            </div>
            <RDialog.Close asChild>
              <IconButton label="Kapat" className="hit -mr-1 size-10 min-h-10 border-line">
                <X className="size-4.5" />
              </IconButton>
            </RDialog.Close>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto px-5.5 pt-2 pb-5.5">{children}</div>
          {footer && <footer className="flex flex-wrap justify-end gap-2.5 px-5.5 pt-2 pb-[max(1.375rem,env(safe-area-inset-bottom))]">{footer}</footer>}
        </RDialog.Content>
      </RDialog.Portal>
    </RDialog.Root>
  );
}

export const Dialog = (p: PanelProps) => (
  <Panel
    {...p}
    className="inset-x-0 bottom-0 max-h-[92dvh] rounded-t-dialog [animation:rise-in_180ms_var(--ease-ui)] sm:inset-auto sm:top-1/2 sm:left-1/2 sm:w-[min(35rem,calc(100vw-2rem))] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-dialog"
  />
);

/** Sağdan açılan çekmece (mobilde tam ekran). `wide` adisyon/sipariş gibi yoğun içerik için. */
export const Drawer = ({ wide, ...p }: PanelProps & { wide?: boolean }) => (
  <Panel
    {...p}
    className={cn('inset-0 [animation:slide-in_220ms_var(--ease-ui)] sm:inset-y-3 sm:right-3 sm:left-auto sm:max-w-[calc(100vw-24px)] sm:rounded-drawer', wide ? 'sm:w-[40rem]' : 'sm:w-[28.75rem]')}
  />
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

const POP = 'z-50 rounded-[18px] border border-line bg-surface shadow-pop';

export function Menu({ trigger, items, header, align = 'end', side }: {
  trigger: ReactElement; items: MenuItem[]; header?: ReactNode; align?: 'start' | 'end'; side?: 'top' | 'right' | 'bottom' | 'left';
}) {
  const [open, setOpen] = useState(false);
  return (
    <DropdownMenu.Root open={open} onOpenChange={setOpen}>
      <DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align={align} side={side} sideOffset={8} collisionPadding={8} className={cn(POP, 'min-w-56 p-1.5')}>
          {header && <DropdownMenu.Label className="mb-1 border-b border-line px-3 py-2">{header}</DropdownMenu.Label>}
          {items.map((item, i) =>
            item === 'separator' ? (
              <DropdownMenu.Separator key={i} className="my-1 h-px bg-line" />
            ) : (
              <DropdownMenu.Item
                key={i}
                disabled={item.disabled}
                onSelect={item.onSelect}
                className={cn('flex min-h-11 cursor-pointer items-center gap-2.5 rounded-[12px] px-3 outline-none data-[disabled]:opacity-50 data-[highlighted]:bg-surface-2', item.danger && 'text-danger')}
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
        <RPopover.Content aria-label={label} align="end" sideOffset={8} collisionPadding={8} className={cn(POP, 'max-h-[70dvh] w-[min(22rem,calc(100vw-1rem))] overflow-y-auto')}>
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
          <RTooltip.Content side={side} sideOffset={8} className="z-50 rounded-full bg-text px-3 py-1.5 text-xs font-semibold text-bg shadow-pop">
            {content}
          </RTooltip.Content>
        </RTooltip.Portal>
      </RTooltip.Root>
    </RTooltip.Provider>
  );
}
