import { ApiError } from '@kn/sdk';
import type { Story, StoryDefault } from '@ladle/react';
import { useState } from 'react';
import { ConfirmDialog } from './ConfirmDialog.tsx';

/** Keyboard and ARIA notes: each component's descriptor `a11y` (Ladle's descriptor panel, spec p2/09 K6). */
export default {
  title: 'blocks/ConfirmDialog',
  meta: { components: ['kn.confirm-dialog'] },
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
