import type { Story, StoryDefault } from '@ladle/react';
import { useState } from 'react';
import { Button } from './Button.tsx';
import { AlertDialog, Dialog } from './Dialog.tsx';

/** Keyboard and ARIA notes: each component's descriptor `a11y` (Ladle's descriptor panel, spec p2/09 K6). */
export default {
  title: 'ui/Dialog',
  meta: { components: ['kn.alert-dialog', 'kn.dialog'] },
} satisfies StoryDefault;

export const Default: Story = () => {
  const [open, setOpen] = useState(true);
  return (
    <div className="p-4">
      <Button onClick={() => setOpen(true)}>Open</Button>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        title="Add field"
        description="Fields store one value per record."
        footer={<Button onClick={() => setOpen(false)}>Done</Button>}
      >
        <p className="text-sm">Dialog content.</p>
      </Dialog>
    </div>
  );
};

export const Confirmation: Story = () => {
  const [open, setOpen] = useState(true);
  return (
    <AlertDialog
      open={open}
      onOpenChange={setOpen}
      title="Delete this record?"
      description="This cannot be undone."
      confirmLabel="Delete"
      onConfirm={() => setOpen(false)}
    />
  );
};

export const ConfirmationBusy: Story = () => (
  <AlertDialog
    open
    onOpenChange={() => {}}
    title="Delete this record?"
    description="This cannot be undone."
    confirmLabel="Delete"
    busy
    onConfirm={() => {}}
  />
);
