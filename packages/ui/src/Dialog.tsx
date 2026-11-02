import { AlertDialog as RadixAlertDialog, Dialog as RadixDialog } from 'radix-ui';
import type { ReactNode } from 'react';
import { Button } from './Button.tsx';
import { cn } from './cn.ts';
import { Icon } from './Icon.tsx';
import { useT } from './i18n.tsx';

const overlay = 'fixed inset-0 z-40 bg-fg/40 backdrop-blur-sm';
const panel =
  'fixed top-1/2 left-1/2 z-50 flex max-h-[90vh] w-[min(32rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 overflow-auto rounded-lg border border-border bg-surface p-6 text-fg shadow-lg';

export interface DialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly title: string;
  readonly description?: string;
  readonly children?: ReactNode;
  /** Buttons at the bottom. */
  readonly footer?: ReactNode;
  readonly testId?: string | undefined;
  readonly className?: string;
}

/**
 * A modal dialog (Radix Dialog). Keyboard: focus moves in and is trapped; Escape closes; focus
 * returns to the opener. ARIA: `role="dialog"`, `aria-modal`, labelled by its title and
 * described by its description.
 */
export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  testId,
  className,
}: DialogProps): ReactNode {
  const t = useT();
  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className={overlay} />
        <RadixDialog.Content
          data-testid={testId}
          className={cn(panel, className)}
          {...(description === undefined ? { 'aria-describedby': undefined } : {})}
        >
          <div className="flex items-start justify-between gap-4">
            <RadixDialog.Title className="font-semibold text-lg">{title}</RadixDialog.Title>
            <RadixDialog.Close asChild>
              <Button variant="ghost" size="icon" aria-label={t('ui.dialog.close')}>
                <Icon name="x" />
              </Button>
            </RadixDialog.Close>
          </div>
          {description === undefined ? null : (
            <RadixDialog.Description className="text-muted-fg text-sm">{description}</RadixDialog.Description>
          )}
          {children}
          {footer === undefined ? null : <div className="flex justify-end gap-2">{footer}</div>}
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}

export interface AlertDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly title: string;
  readonly description: string;
  readonly confirmLabel: string;
  readonly cancelLabel?: string;
  readonly onConfirm: () => void;
  /** `danger` for a destructive action. */
  readonly tone?: 'danger' | 'primary';
  readonly busy?: boolean;
  readonly confirmTestId?: string | undefined;
  readonly testId?: string | undefined;
  readonly children?: ReactNode;
}

/**
 * A confirmation (Radix AlertDialog). Keyboard: focus starts on Cancel; Escape cancels; Enter
 * activates the focused button. ARIA: `role="alertdialog"`, labelled by its title and described
 * by its description.
 */
export function AlertDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  cancelLabel,
  onConfirm,
  tone = 'danger',
  busy = false,
  confirmTestId,
  testId,
  children,
}: AlertDialogProps): ReactNode {
  const t = useT();
  return (
    <RadixAlertDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixAlertDialog.Portal>
        <RadixAlertDialog.Overlay className={overlay} />
        <RadixAlertDialog.Content data-testid={testId} className={panel}>
          <RadixAlertDialog.Title className="font-semibold text-lg">{title}</RadixAlertDialog.Title>
          <RadixAlertDialog.Description className="text-muted-fg text-sm">{description}</RadixAlertDialog.Description>
          {children}
          <div className="flex justify-end gap-2">
            <RadixAlertDialog.Cancel asChild>
              <Button variant="secondary">{cancelLabel ?? t('ui.dialog.cancel')}</Button>
            </RadixAlertDialog.Cancel>
            <Button
              variant={tone}
              testId={confirmTestId}
              disabled={busy}
              aria-busy={busy || undefined}
              onClick={(event) => {
                event.preventDefault();
                onConfirm();
              }}
            >
              {confirmLabel}
            </Button>
          </div>
        </RadixAlertDialog.Content>
      </RadixAlertDialog.Portal>
    </RadixAlertDialog.Root>
  );
}
