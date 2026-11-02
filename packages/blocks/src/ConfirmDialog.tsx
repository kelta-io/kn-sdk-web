import { classifyError, isApiError } from '@kn/sdk';
import { AlertDialog, ErrorMessage, toast, useT } from '@kn/ui';
import { type ReactNode, useState } from 'react';

export interface ConfirmDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly title: string;
  readonly description: string;
  /** Default "Delete". */
  readonly confirmLabel?: string | undefined;
  /**
   * Runs the action. `force` is true on the second run, after the server answered `409`
   * `CONFIRMATION_REQUIRED` and the user confirmed again (`?confirmDestructive=true`).
   */
  readonly onConfirm: (force: boolean) => Promise<void>;
  /** After the action succeeded and the dialog closed. */
  readonly onDone?: (() => void) | undefined;
}

type Stage = { readonly kind: 'confirm' } | { readonly kind: 'cascade'; readonly count: number };

function recordsToDelete(error: unknown): number {
  const records = isApiError(error) ? error.errors[0]?.meta?.records : undefined;
  return typeof records === 'number' ? records : 0;
}

/**
 * A destructive confirmation with spec p1/11's flow (§Errors): confirm (`confirm-dialog-confirm`),
 * run the action; on `409` `CONFIRMATION_REQUIRED` a second dialog says how many records go
 * ("This will permanently delete <n> records.") and runs it again with `force`. A `403`
 * `READ_ONLY_COLLECTION` closes it with a toast; any other error shows `error-message` in the
 * dialog. Keyboard and ARIA: `AlertDialog` (focus starts on Cancel, Escape cancels).
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  onConfirm,
  onDone,
}: ConfirmDialogProps): ReactNode {
  const t = useT();
  const [stage, setStage] = useState<Stage>({ kind: 'confirm' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  function reset(): void {
    setStage({ kind: 'confirm' });
    setBusy(false);
    setError(null);
  }

  function close(): void {
    reset();
    onOpenChange(false);
  }

  async function run(): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      await onConfirm(stage.kind === 'cascade');
    } catch (failure) {
      const kind = classifyError(failure);
      if (kind === 'confirmation-required' && stage.kind === 'confirm') {
        setBusy(false);
        setStage({ kind: 'cascade', count: recordsToDelete(failure) });
        return;
      }
      if (kind === 'read-only') {
        close();
        toast(isApiError(failure) && failure.detail !== null ? failure.detail : t('blocks.error.title'), 'danger');
        return;
      }
      setBusy(false);
      setError(failure);
      return;
    }
    close();
    onDone?.();
  }

  const failure =
    error === null ? null : (
      <ErrorMessage
        title={classifyError(error) === 'busy' ? t('blocks.error.busy') : t('blocks.error.title')}
        detail={isApiError(error) ? error.detail : null}
        requestId={isApiError(error) ? error.requestId : null}
      />
    );
  const label = confirmLabel ?? t('blocks.delete.confirm');
  return (
    <>
      <AlertDialog
        open={open && stage.kind === 'confirm'}
        onOpenChange={(next) => (next ? onOpenChange(true) : close())}
        title={title}
        description={description}
        confirmLabel={label}
        confirmTestId="confirm-dialog-confirm"
        busy={busy}
        onConfirm={() => void run()}
      >
        {failure}
      </AlertDialog>
      <AlertDialog
        open={open && stage.kind === 'cascade'}
        onOpenChange={(next) => (next ? onOpenChange(true) : close())}
        title={t('blocks.delete.cascadeTitle')}
        description={t('blocks.delete.cascade', { count: stage.kind === 'cascade' ? stage.count : 0 })}
        confirmLabel={label}
        confirmTestId="confirm-dialog-confirm"
        busy={busy}
        onConfirm={() => void run()}
      >
        {failure}
      </AlertDialog>
    </>
  );
}
