import type { Story, StoryDefault } from '@ladle/react';
import { useState } from 'react';
import { RecordConflictDialog } from './RecordConflictDialog.tsx';

/** Keyboard and ARIA notes: each component's descriptor `a11y` (Ladle's descriptor panel, spec p2/09 K6). */
export default {
  title: 'blocks/RecordConflictDialog',
  meta: { components: ['kn.record-conflict-dialog'] },
} satisfies StoryDefault;

export const Default: Story = () => {
  const [open, setOpen] = useState(true);
  return <RecordConflictDialog open={open} onKeepEditing={() => setOpen(false)} onReload={() => setOpen(false)} />;
};

export const Reloading: Story = () => <RecordConflictDialog open busy onKeepEditing={() => {}} onReload={() => {}} />;
