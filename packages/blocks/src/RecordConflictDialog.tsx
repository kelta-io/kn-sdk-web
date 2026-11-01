import { Button, Dialog, useT } from '@kn/ui';
import type { ReactNode } from 'react';

export interface RecordConflictDialogProps {
  readonly open: boolean;
  /** Discard the edits and load the latest version. */
  readonly onReload: () => void;
  /** Close the prompt and keep the edits. */
  readonly onKeepEditing: () => void;
  readonly busy?: boolean | undefined;
}

/**
 * The conflict prompt after `409` `STALE_WRITE` (spec p1/11 → Record form): someone saved the
 * record since it was loaded. "Reload latest" discards the edits; "Keep editing" closes the
 * prompt. Keyboard and ARIA: `Dialog` (Escape keeps editing). Test id `record-conflict-dialog`.
 */
export function RecordConflictDialog({
  open,
  onReload,
  onKeepEditing,
  busy = false,
}: RecordConflictDialogProps): ReactNode {
  const t = useT();
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          onKeepEditing();
        }
      }}
      title={t('blocks.conflict.title')}
      description={t('blocks.conflict.description')}
      testId="record-conflict-dialog"
      footer={
        <>
          <Button variant="secondary" onClick={onKeepEditing}>
            {t('blocks.conflict.keep')}
          </Button>
          <Button onClick={onReload} disabled={busy} aria-busy={busy || undefined}>
            {t('blocks.conflict.reload')}
          </Button>
        </>
      }
    />
  );
}
