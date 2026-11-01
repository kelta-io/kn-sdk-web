import type { Story, StoryDefault } from '@ladle/react';
import { useState } from 'react';
import { RecordConflictDialog } from './RecordConflictDialog.tsx';

/**
 * Keyboard: focus moves into the dialog; Tab cycles Close, Keep editing and Reload latest;
 * Escape keeps editing. ARIA: `dialog`, labelled by its title and described by its text.
 */
export default {
  title: 'blocks/RecordConflictDialog',
  meta: { a11y: 'dialog; Escape keeps editing' },
} satisfies StoryDefault;

export const Default: Story = () => {
  const [open, setOpen] = useState(true);
  return <RecordConflictDialog open={open} onKeepEditing={() => setOpen(false)} onReload={() => setOpen(false)} />;
};

export const Reloading: Story = () => <RecordConflictDialog open busy onKeepEditing={() => {}} onReload={() => {}} />;
