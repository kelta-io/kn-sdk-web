import { ApiError } from '@kn/sdk';
import type { Story, StoryDefault } from '@ladle/react';
import { useState } from 'react';
import { ConfirmDialog } from './ConfirmDialog.tsx';

/**
 * Keyboard: focus starts on Cancel; Tab moves to the confirm button; Enter or Space activates;
 * Escape cancels. After `409` `CONFIRMATION_REQUIRED` a second dialog takes focus the same way.
 * ARIA: `alertdialog`, labelled by its title and described by its text.
 */
export default {
  title: 'blocks/ConfirmDialog',
  meta: { a11y: 'alertdialog; focus starts on Cancel; Escape cancels; second confirmation with the count' },
} satisfies StoryDefault;

export const Default: Story = () => {
  const [open, setOpen] = useState(true);
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={setOpen}
      title="Delete this record?"
      description="This cannot be undone."
      onConfirm={async () => {}}
    />
  );
};

/** The server asks again: confirm once to see the second dialog with the count. */
export const NeedsSecondConfirmation: Story = () => {
  const [open, setOpen] = useState(true);
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={setOpen}
      title="Delete this collection?"
      description="This cannot be undone."
      onConfirm={async (force) => {
        if (!force) {
          throw new ApiError({
            kind: 'http',
            status: 409,
            errors: [{ status: '409', code: 'CONFIRMATION_REQUIRED', meta: { records: 2 } }],
          });
        }
      }}
    />
  );
};
